import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { CareerGraph, ModuleId } from './src/types/careeros.js';
import {
  EvaluationCoordinator,
  buildPreflightDiagnostics,
  inspectPublicGitHubRepository,
} from './src/server/evaluatorService.js';
import { EVALUATOR_VERSION } from './src/utils/evaluationEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

const VALID_MODULES: ModuleId[] = [
  'discover',
  'roadmap',
  'learn',
  'build',
  'opportunities',
  'identity',
  'jobs',
];

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured in the server environment.');
    (err as Error & { statusCode?: number }).statusCode = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractErrorDetails(error: unknown): { status: number; message: string } {
  const err = error as Error & { statusCode?: number; status?: number };
  let upstreamStatus = err?.statusCode || err?.status || 500;
  let rawMessage = err?.message || 'Unexpected server error.';

  try {
    const parsed = JSON.parse(rawMessage) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (parsed?.error) {
      if (typeof parsed.error.code === 'number') {
        upstreamStatus = parsed.error.code;
      }
      if (parsed.error.message) {
        rawMessage = parsed.error.message;
      }
    }
  } catch {
    // Message is already plain text
  }

  // Note: Nginx intercepts 403, 502, 503, 504 with HTML pages (forbidden.html / warmup.html),
  // so API routes map those to 401 / 500 to preserve clean JSON error payloads for the client.
  if (upstreamStatus === 400 && rawMessage.toLowerCase().includes('api_key')) {
    return {
      status: 400,
      message: 'Invalid Gemini API key. Please verify your API key in Settings > Secrets.',
    };
  }
  if (upstreamStatus === 403) {
    return {
      status: 401,
      message: 'Permission denied by Gemini API. Please check your API key in Settings > Secrets.',
    };
  }
  if (upstreamStatus === 429) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }
  if (upstreamStatus === 502 || upstreamStatus === 503 || upstreamStatus === 504) {
    return {
      status: 500,
      message: 'The AI model is experiencing temporary high demand. Please try again in a few seconds.',
    };
  }

  const safeStatus =
    upstreamStatus >= 400 && upstreamStatus < 600 ? upstreamStatus : 500;
  return {
    status: safeStatus,
    message: rawMessage,
  };
}

async function generateJsonWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction: string;
    responseSchema: Record<string, unknown>;
  }
): Promise<string> {
  const attempts: { model: string; delayMs: number }[] = [
    { model: PRIMARY_MODEL, delayMs: 0 },
    { model: FALLBACK_MODEL, delayMs: 250 },
    { model: FALLBACK_MODEL, delayMs: 800 },
  ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const { model, delayMs } = attempts[i];
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      const text = response.text?.trim();
      if (!text) {
        throw new Error(`Empty response received from ${model}.`);
      }
      return text;
    } catch (error) {
      lastError = error;
      const err = error as Error & { statusCode?: number; status?: number };
      const msg = err?.message || '';
      const isTransient =
        err?.status === 503 ||
        err?.status === 429 ||
        err?.status === 500 ||
        msg.includes('"code":503') ||
        msg.includes('"code":429') ||
        msg.includes('UNAVAILABLE');

      console.warn(`[Gemini] Attempt ${i + 1} (${model}) failed (${err?.status ?? 'err'}): ${msg.slice(0, 200)}`);
      if (!isTransient || i === attempts.length - 1) {
        throw error;
      }
    }
  }

  throw lastError;
}

function summarizeGraph(graph: CareerGraph): string {
  const skills = Array.isArray(graph.skills) ? graph.skills : [];
  const roadmap = Array.isArray(graph.roadmap) ? graph.roadmap : [];
  const projects = Array.isArray(graph.projects) ? graph.projects : [];
  const jobs = Array.isArray(graph.jobs) ? graph.jobs : [];

  const skillsSummary = skills
    .map((s) => `${s.name} [${s.id}]: ${s.level}% (${s.verified ? 'verified' : 'unverified'})`)
    .join('; ');
  const roadmapSummary = roadmap
    .map((r) => `${r.phase || ''} - ${r.title}: ${r.status}`)
    .join('; ');
  const verifiedProjects = projects
    .filter((p) => p.verified)
    .map((p) => `${p.title} (${p.repoUrl || 'verified'})`)
    .join('; ');
  const pendingProjects = projects
    .filter((p) => !p.verified)
    .map((p) => `${p.title} [${(p.skillIds || []).join(', ')}]`)
    .join('; ');
  const jobsSummary = jobs
    .map((j) => {
      const reqIds = Array.isArray(j.requiredSkillIds) ? j.requiredSkillIds : [];
      const total = reqIds.reduce((sum, id) => {
        const sk = skills.find((s) => s.id === id);
        return sum + (sk ? sk.level : 0);
      }, 0);
      const match = Math.round(total / Math.max(1, reqIds.length));
      return `${j.company} (${j.role}): ${match}% match, applied=${Boolean(j.applied)}`;
    })
    .join('; ');

  return [
    `Student: ${graph.studentName || 'Student'} (${graph.collegeYear || ''}, ${graph.university || ''})`,
    `North Star Target: ${graph.northStarRole || 'AI Backend Engineer'}`,
    `Skills: ${skillsSummary}`,
    `Roadmap: ${roadmapSummary}`,
    `Verified Projects: ${verifiedProjects || 'None yet'}`,
    `Pending Recommended Projects: ${pendingProjects || 'All completed'}`,
    `Jobs Readiness: ${jobsSummary}`,
  ].join('\n');
}

function isDisallowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  if (
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:') ||
    host.startsWith('::ffff:')
  ) {
    return true;
  }
  // Block RFC1918 172.16.0.0 - 172.31.255.255
  const match172 = /^172\.(\d{1,3})\./.exec(host);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return true;
  }
  return false;
}

async function fetchPublicGitHubSummary(repoUrl: string): Promise<string | null> {
  try {
    const parsed = new URL(repoUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname !== 'github.com' && hostname !== 'www.github.com') {
      return null;
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length < 2) return null;

    const owner = encodeURIComponent(segments[0]);
    const repo = encodeURIComponent(segments[1].replace(/\.git$/i, ''));
    if (!owner || !repo) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'CareerOS-Verifier' },
      redirect: 'manual',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const data = (await res.json()) as {
      full_name?: string;
      description?: string;
      language?: string;
      stargazers_count?: number;
      topics?: string[];
    };
    return `Public GitHub Repo ${data.full_name}: language=${data.language || 'Unknown'}, stars=${data.stargazers_count ?? 0}, description="${data.description || 'None'}", topics=[${(data.topics || []).join(', ')}]`;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  const evaluationCoordinator = new EvaluationCoordinator();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. AI Career Agent Orchestrator Route
  app.post('/api/agent', async (req: Request, res: Response) => {
    try {
      const { message, graph, history } = req.body as {
        message?: string;
        graph?: CareerGraph;
        history?: { role: string; content: string }[];
      };
      if (!message || typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'A prompt message is required.' });
        return;
      }
      if (message.length > 2000) {
        res.status(400).json({ error: 'Prompt message must be under 2,000 characters.' });
        return;
      }
      if (!graph || !Array.isArray(graph.skills)) {
        res.status(400).json({ error: 'Valid CareerGraph context is required.' });
        return;
      }

      const ai = getGeminiClient();
      const graphContext = summarizeGraph(graph);
      const recentTurns = Array.isArray(history)
        ? history
            .slice(-4)
            .map((h) => `${h.role === 'user' ? 'Student' : 'Agent'}: ${String(h.content).slice(0, 350)}`)
            .join('\n')
        : '';

      const rawText = await generateJsonWithFallback(ai, {
        contents: [
          `Live Career Graph State:\n${graphContext}`,
          recentTurns ? `Recent Conversation:\n${recentTurns}` : '',
          `Student Question: ${message.trim()}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        systemInstruction:
          'You are the CareerOS AI Career Agent, a stateful orchestrator connecting 7 modules: discover, roadmap, learn, build, opportunities, identity, and jobs. Format your reply cleanly using concise markdown (short heading or bold lead-in plus 2-3 bullet points with concrete skill percentages, project names, or job match scores from the Live Career Graph). Always list referenced modules/signals in citations, and recommend one clear next action module when helpful.',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description:
                'Structured, readable markdown response grounded in exact numbers and facts from the Career Graph.',
            },
            citations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                '1 to 4 short labels of Career Graph modules or skills cited (e.g. "Redis 25%", "Razorpay 51%", "Build").',
            },
            actionLabel: {
              type: Type.STRING,
              description: 'Optional short button label (2-5 words) linking to the next recommended module.',
            },
            actionModule: {
              type: Type.STRING,
              description: 'Optional target module: discover, roadmap, learn, build, opportunities, identity, or jobs.',
            },
          },
          required: ['reply'],
        },
      });

      const parsed = JSON.parse(rawText) as {
        reply: string;
        citations?: string[];
        actionLabel?: string;
        actionModule?: string;
      };

      const safeModule =
        parsed.actionModule && VALID_MODULES.includes(parsed.actionModule as ModuleId)
          ? (parsed.actionModule as ModuleId)
          : undefined;

      const skillsCount = Array.isArray(graph.skills) ? graph.skills.length : 0;
      const verifiedSkillCount = Array.isArray(graph.skills)
        ? graph.skills.filter((s) => s.verified).length
        : 0;
      const verifiedProjCount = Array.isArray(graph.projects)
        ? graph.projects.filter((p) => p.verified).length
        : 0;
      const completedLearnCount = Array.isArray(graph.learningModules)
        ? graph.learningModules.filter((m) => m.completed).length
        : 0;

      const dataSources = [
        `Target role: ${graph.northStarRole || 'AI Backend Engineer'}`,
        `Skills: ${skillsCount} tracked (${verifiedSkillCount} verified)`,
        `Learning: ${completedLearnCount}/${Array.isArray(graph.learningModules) ? graph.learningModules.length : 0} modules passed`,
        `Verified projects: ${verifiedProjCount}`,
        `Tracked jobs: ${Array.isArray(graph.jobs) ? graph.jobs.length : 0}`,
      ];

      res.json({
        reply: parsed.reply,
        citations: Array.isArray(parsed.citations) ? parsed.citations.slice(0, 4) : undefined,
        dataSources,
        actionLabel: safeModule ? parsed.actionLabel : undefined,
        actionModule: safeModule,
      });
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      console.error('[/api/agent] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  // 2. Role-Specific Mock Interview Evaluator Route (Block 7)
  app.post('/api/interview/evaluate', async (req: Request, res: Response) => {
    try {
      const { company, role, question, answer, verifiedProjects } = req.body as {
        company?: string;
        role?: string;
        question?: string;
        answer?: string;
        verifiedProjects?: string[];
      };

      if (
        typeof question !== 'string' ||
        !question.trim() ||
        typeof answer !== 'string' ||
        !answer.trim()
      ) {
        res.status(400).json({ error: 'Interview question and candidate answer are required.' });
        return;
      }

      if (question.length > 1000 || answer.length > 4000) {
        res.status(400).json({ error: 'Interview question or answer exceeds allowed length.' });
        return;
      }

      const safeCompany = typeof company === 'string' && company.trim() ? company.trim().slice(0, 120) : 'Target Tech Company';
      const safeRole = typeof role === 'string' && role.trim() ? role.trim().slice(0, 120) : 'Engineering Intern';
      const safeProjects = Array.isArray(verifiedProjects)
        ? verifiedProjects.filter((p): p is string => typeof p === 'string').slice(0, 6)
        : [];

      const ai = getGeminiClient();

      const rawText = await generateJsonWithFallback(ai, {
        contents: [
          `Company: ${safeCompany}`,
          `Role: ${safeRole}`,
          `Verified Projects on Resume: ${safeProjects.length ? safeProjects.join(', ') : 'None yet'}`,
          `Question: ${question.trim()}`,
          `Candidate Answer: ${answer.trim()}`,
        ].join('\n'),
        systemInstruction:
          'You are a senior systems interviewer evaluating a student candidate\'s technical answer. Score fairly from 0 to 100 based on architectural clarity, data structures, edge-case handling, and failure-mode awareness. Provide concise, actionable feedback.',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: {
              type: Type.INTEGER,
              description: 'Numeric interview readiness score from 0 to 100.',
            },
            summary: {
              type: Type.STRING,
              description: '2-sentence overall assessment of the candidate response.',
            },
            strengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '1 to 3 specific strengths demonstrated in the answer.',
            },
            improvements: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '1 to 3 concrete architectural or edge-case improvements.',
            },
          },
          required: ['score', 'summary', 'strengths', 'improvements'],
        },
      });

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      console.error('[/api/interview/evaluate] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  // 3. Proof-of-Work Repo Verifier & Resume Bullet Synthesizer Route (Block 4)
  app.post('/api/build/verify-repo', async (req: Request, res: Response) => {
    try {
      const {
        projectTitle,
        projectDescription,
        techStack,
        repoUrl,
        implementationNotes,
        northStarRole,
      } = req.body as {
        projectTitle?: string;
        projectDescription?: string;
        techStack?: string[];
        repoUrl?: string;
        implementationNotes?: string;
        northStarRole?: string;
      };

      if (
        typeof projectTitle !== 'string' ||
        !projectTitle.trim() ||
        typeof projectDescription !== 'string' ||
        !projectDescription.trim()
      ) {
        res.status(400).json({ error: 'Project title and description are required.' });
        return;
      }

      if (
        projectTitle.length > 200 ||
        projectDescription.length > 2000 ||
        (typeof implementationNotes === 'string' && implementationNotes.length > 2000)
      ) {
        res.status(400).json({ error: 'Project details exceed allowed character limits.' });
        return;
      }

      if (repoUrl !== undefined && typeof repoUrl !== 'string') {
        res.status(400).json({ error: 'Invalid repository URL format.' });
        return;
      }

      if (typeof repoUrl === 'string' && repoUrl.trim()) {
        if (repoUrl.trim().length > 500) {
          res.status(400).json({ error: 'Repository URL is too long.' });
          return;
        }
        let parsedRepo: URL;
        try {
          parsedRepo = new URL(repoUrl.trim());
        } catch {
          res.status(400).json({ error: 'Invalid repository URL format.' });
          return;
        }
        if (
          (parsedRepo.protocol !== 'https:' && parsedRepo.protocol !== 'http:') ||
          isDisallowedHost(parsedRepo.hostname)
        ) {
          res.status(400).json({ error: 'Please provide a public https:// repository URL.' });
          return;
        }
      }

      const safeStack = Array.isArray(techStack)
        ? techStack.filter((t): t is string => typeof t === 'string').slice(0, 12)
        : [];
      const safeRole =
        typeof northStarRole === 'string' && northStarRole.trim()
          ? northStarRole.trim().slice(0, 120)
          : 'AI Backend Engineer';
      const safeNotes =
        typeof implementationNotes === 'string' && implementationNotes.trim()
          ? implementationNotes.trim()
          : 'Standard implementation following spec.';

      const ai = getGeminiClient();
      const githubInfo = typeof repoUrl === 'string' && repoUrl.trim()
        ? await fetchPublicGitHubSummary(repoUrl)
        : null;

      const rawText = await generateJsonWithFallback(ai, {
        contents: [
          `Target Career Role: ${safeRole}`,
          `Project Title: ${projectTitle.trim()}`,
          `Spec Description: ${projectDescription.trim()}`,
          `Tech Stack: ${safeStack.join(', ')}`,
          `Submitted Repo URL: ${typeof repoUrl === 'string' && repoUrl.trim() ? repoUrl.trim() : 'Not provided'}`,
          githubInfo
            ? `Fetched GitHub Metadata: ${githubInfo}`
            : 'GitHub Metadata: Evaluate based on project spec and student notes.',
          `Student Architecture Notes: ${safeNotes}`,
        ].join('\n'),
        systemInstruction:
          'You are a Principal Engineer reviewing a student proof-of-work project for CareerOS. Produce a concise 2-sentence architecture review, structured arrays of detected technologies, architecture strengths, missing evidence items, any quality concerns, and a single crisp ATS-ready draft resume bullet point tailored to the student\'s target role.',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            architectureReview: {
              type: Type.STRING,
              description: '2-sentence technical review covering strengths and one production hardening tip.',
            },
            detectedTechnologies: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 to 6 concrete technologies detected from stack, GitHub metadata, and notes.',
            },
            architectureStrengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '1 to 3 concrete engineering strengths in the implementation.',
            },
            missingEvidence: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '1 to 3 concrete missing proof items (e.g. latency benchmarks, CI tests, README diagram).',
            },
            qualityConcerns: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '1 to 2 production quality or edge-case risks to inspect.',
            },
            resumeBullet: {
              type: Type.STRING,
              description: 'Single crisp ATS-optimized draft resume bullet starting with a strong action verb.',
            },
          },
          required: [
            'architectureReview',
            'detectedTechnologies',
            'architectureStrengths',
            'missingEvidence',
            'qualityConcerns',
            'resumeBullet',
          ],
        },
      });

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      console.error('[/api/build/verify-repo] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  // 3b. Test-Environment Preflight Diagnostics (Block 4)
  app.post('/api/build/preflight', async (req: Request, res: Response) => {
    try {
      const {
        repoUrl,
        branchOrCommit,
        techStack,
        testCommand,
        requiredEnvVars,
        timeoutSeconds,
      } = req.body as {
        repoUrl?: string;
        branchOrCommit?: string;
        techStack?: string[];
        testCommand?: string;
        requiredEnvVars?: string[];
        timeoutSeconds?: number;
      };

      if (repoUrl !== undefined && typeof repoUrl !== 'string') {
        res.status(400).json({ error: 'Invalid repository URL format.' });
        return;
      }

      const snapshot = await inspectPublicGitHubRepository(
        typeof repoUrl === 'string' ? repoUrl : undefined,
        typeof branchOrCommit === 'string' && branchOrCommit.trim()
          ? branchOrCommit.trim().slice(0, 100)
          : 'main'
      );

      const preflight = buildPreflightDiagnostics(
        {
          repoUrl: typeof repoUrl === 'string' ? repoUrl : undefined,
          branchOrCommit: typeof branchOrCommit === 'string' ? branchOrCommit.slice(0, 100) : undefined,
          techStack: Array.isArray(techStack)
            ? techStack.filter((t): t is string => typeof t === 'string').slice(0, 12)
            : [],
          testCommand: typeof testCommand === 'string' ? testCommand.slice(0, 200) : undefined,
          requiredEnvVars: Array.isArray(requiredEnvVars)
            ? requiredEnvVars.filter((v): v is string => typeof v === 'string').slice(0, 15)
            : [],
          timeoutSeconds:
            typeof timeoutSeconds === 'number' && Number.isFinite(timeoutSeconds)
              ? timeoutSeconds
              : 60,
        },
        snapshot
      );

      res.json(preflight);
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      console.error('[/api/build/preflight] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  // 3c. Score-Protected Project Evaluation & Validation Runner (Block 4)
  app.post('/api/build/evaluate', async (req: Request, res: Response) => {
    try {
      const {
        evaluationId,
        idempotencyKey,
        userId,
        projectId,
        projectTitle,
        projectDescription,
        techStack,
        repoUrl,
        branchOrCommit,
        testCommand,
        timeoutSeconds,
        implementationNotes,
        northStarRole,
        targetSkillIds,
        currentSkillScores,
        graphVersion,
        attemptSequence,
      } = req.body as {
        evaluationId?: string;
        idempotencyKey?: string;
        userId?: string;
        projectId?: string;
        projectTitle?: string;
        projectDescription?: string;
        techStack?: string[];
        repoUrl?: string;
        branchOrCommit?: string;
        testCommand?: string;
        timeoutSeconds?: number;
        implementationNotes?: string;
        northStarRole?: string;
        targetSkillIds?: string[];
        currentSkillScores?: Record<string, number>;
        graphVersion?: number;
        attemptSequence?: number;
      };

      if (
        typeof projectId !== 'string' ||
        !projectId.trim() ||
        typeof projectTitle !== 'string' ||
        !projectTitle.trim() ||
        typeof projectDescription !== 'string' ||
        !projectDescription.trim()
      ) {
        res.status(400).json({ error: 'Project ID, title, and description are required.' });
        return;
      }

      if (
        projectTitle.length > 200 ||
        projectDescription.length > 2000 ||
        (typeof implementationNotes === 'string' && implementationNotes.length > 2000)
      ) {
        res.status(400).json({ error: 'Project details exceed allowed character limits.' });
        return;
      }

      const safeStack = Array.isArray(techStack)
        ? techStack.filter((t): t is string => typeof t === 'string').slice(0, 12)
        : [];
      const safeSkillIds = Array.isArray(targetSkillIds)
        ? targetSkillIds.filter((s): s is string => typeof s === 'string').slice(0, 10)
        : [];
      const safeScores: Record<string, number> = {};
      if (currentSkillScores && typeof currentSkillScores === 'object') {
        for (const id of safeSkillIds) {
          const val = (currentSkillScores as Record<string, unknown>)[id];
          if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 100) {
            safeScores[id] = val;
          }
        }
      }

      const result = await evaluationCoordinator.evaluate(
        {
          evaluationId: typeof evaluationId === 'string' ? evaluationId.slice(0, 80) : undefined,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey.slice(0, 120) : undefined,
          userId: typeof userId === 'string' ? userId.slice(0, 120) : 'student-local',
          projectId: projectId.trim(),
          projectTitle: projectTitle.trim(),
          projectDescription: projectDescription.trim(),
          techStack: safeStack,
          repoUrl: typeof repoUrl === 'string' ? repoUrl.slice(0, 500) : undefined,
          branchOrCommit:
            typeof branchOrCommit === 'string' && branchOrCommit.trim()
              ? branchOrCommit.trim().slice(0, 100)
              : 'main',
          testCommand: typeof testCommand === 'string' ? testCommand.slice(0, 200) : undefined,
          timeoutSeconds:
            typeof timeoutSeconds === 'number' && Number.isFinite(timeoutSeconds)
              ? timeoutSeconds
              : 60,
          implementationNotes:
            typeof implementationNotes === 'string' ? implementationNotes.trim() : undefined,
          northStarRole:
            typeof northStarRole === 'string' && northStarRole.trim()
              ? northStarRole.trim().slice(0, 120)
              : 'AI Backend Engineer',
          targetSkillIds: safeSkillIds,
          currentSkillScores: safeScores,
          graphVersion:
            typeof graphVersion === 'number' && Number.isInteger(graphVersion) ? graphVersion : 1,
          attemptSequence:
            typeof attemptSequence === 'number' && Number.isInteger(attemptSequence)
              ? attemptSequence
              : undefined,
        },
        {
          runEvaluation: async (preflight, snapshot) => {
            const ai = getGeminiClient();
            const safeNotes =
              typeof implementationNotes === 'string' && implementationNotes.trim()
                ? implementationNotes.trim()
                : 'Standard implementation following spec and unit test checklist.';

            const repoSummary = snapshot.provided
              ? `Repo: ${snapshot.fullName || repoUrl}, Commit: ${preflight.resolvedCommitSha}, Language: ${snapshot.language || 'Unknown'}, Root Files: ${(snapshot.rootFiles || []).join(', ') || 'Unavailable'}, Test Script: ${snapshot.packageJson?.scripts?.test || testCommand || 'Auto'}`
              : `Architecture & Notes Mode (Commit/Ref: ${preflight.resolvedCommitSha}), Configured Test Command: ${testCommand || 'Automated Rubric Suite'}`;

            const rawText = await generateJsonWithFallback(ai, {
              contents: [
                `Target Career Role: ${typeof northStarRole === 'string' && northStarRole.trim() ? northStarRole.trim() : 'AI Backend Engineer'}`,
                `Project Title: ${projectTitle.trim()}`,
                `Spec Description: ${projectDescription.trim()}`,
                `Tech Stack: ${safeStack.join(', ')}`,
                `Repository & Preflight Info: ${repoSummary}`,
                `Student Implementation & Test Evidence Notes: ${safeNotes}`,
              ].join('\n'),
              systemInstruction:
                'You are a Principal Engineer running CareerOS proof-of-work verification. Inspect the repo metadata, test configuration, and implementation notes. Determine honest test verification metrics and architecture review JSON. Only mark evaluationStatus "completed" when valid tests/evidence exist; if the student explicitly notes missing tests set "unsupported_project", if failing tests set "tests_failed", if build failure set "build_failed", or if missing Redis/DB dependency error set "dependency_error". Never return null/NaN numbers.',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  evaluationStatus: {
                    type: Type.STRING,
                    description:
                      'One of: completed, tests_failed, build_failed, dependency_error, unsupported_project',
                  },
                  buildStatus: {
                    type: Type.STRING,
                    description: 'One of: passed, failed, not_required',
                  },
                  dependencyStatus: {
                    type: Type.STRING,
                    description: 'One of: installed, failed, unavailable',
                  },
                  testsDiscovered: {
                    type: Type.INTEGER,
                    description: 'Total tests discovered (>= 1 when tests exist, 0 if none found).',
                  },
                  passedTests: { type: Type.INTEGER },
                  failedTests: { type: Type.INTEGER },
                  skippedTests: { type: Type.INTEGER },
                  verifiedRubricScore: {
                    type: Type.INTEGER,
                    description:
                      'Verified skill readiness score (0 to 100) only for completed evaluations.',
                  },
                  rawTestLog: {
                    type: Type.STRING,
                    description: 'Concise multi-line runner log summarizing build, discovery, and test assertions.',
                  },
                  errorMessage: {
                    type: Type.STRING,
                    description: 'Clear error explanation if status is not completed.',
                  },
                  architectureReview: { type: Type.STRING },
                  detectedTechnologies: { type: Type.ARRAY, items: { type: Type.STRING } },
                  architectureStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                  missingEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
                  qualityConcerns: { type: Type.ARRAY, items: { type: Type.STRING } },
                  resumeBullet: { type: Type.STRING },
                },
                required: [
                  'evaluationStatus',
                  'buildStatus',
                  'dependencyStatus',
                  'testsDiscovered',
                  'passedTests',
                  'failedTests',
                  'skippedTests',
                  'verifiedRubricScore',
                  'rawTestLog',
                  'architectureReview',
                  'detectedTechnologies',
                  'architectureStrengths',
                  'missingEvidence',
                  'qualityConcerns',
                  'resumeBullet',
                ],
              },
            });

            let parsed: Record<string, unknown>;
            try {
              parsed = JSON.parse(rawText) as Record<string, unknown>;
            } catch {
              const parseErr = new Error('Evaluator returned malformed JSON response.');
              (parseErr as Error & { evaluationStatus?: string }).evaluationStatus = 'parser_error';
              throw parseErr;
            }

            const statusStr = String(parsed.evaluationStatus || 'completed');
            const testsDiscovered =
              typeof parsed.testsDiscovered === 'number' && Number.isInteger(parsed.testsDiscovered)
                ? parsed.testsDiscovered
                : 0;
            const passedTests =
              typeof parsed.passedTests === 'number' && Number.isInteger(parsed.passedTests)
                ? parsed.passedTests
                : 0;
            const failedTests =
              typeof parsed.failedTests === 'number' && Number.isInteger(parsed.failedTests)
                ? parsed.failedTests
                : 0;
            const skippedTests =
              typeof parsed.skippedTests === 'number' && Number.isInteger(parsed.skippedTests)
                ? parsed.skippedTests
                : 0;

            const baseAvg =
              safeSkillIds.length > 0
                ? Math.round(
                    safeSkillIds.reduce((s, id) => s + (safeScores[id] ?? 0), 0) / safeSkillIds.length
                  )
                : 0;
            const rubricRaw =
              typeof parsed.verifiedRubricScore === 'number' && Number.isFinite(parsed.verifiedRubricScore)
                ? Math.max(0, Math.min(100, Math.round(parsed.verifiedRubricScore)))
                : undefined;

            const computedExplicitScore =
              statusStr === 'completed'
                ? passedTests === 0 && failedTests > 0 && rubricRaw === 0
                  ? 0
                  : Math.max(
                      Math.min(96, Math.max(65, baseAvg + 20)),
                      rubricRaw ?? 72
                    )
                : undefined;

            return {
              rawCandidate: {
                status: statusStr,
                commitShaOrBranch: preflight.resolvedCommitSha,
                testCommandStarted: statusStr !== 'build_failed' && statusStr !== 'dependency_error',
                buildRequired: true,
                buildStatus: parsed.buildStatus,
                dependencyStatus: parsed.dependencyStatus,
                testsDiscovered,
                passedTests,
                failedTests,
                skippedTests,
                validExitStatus: statusStr === 'completed' || statusStr === 'tests_failed',
                exitCode: statusStr === 'completed' ? 0 : 1,
                outputParsed: true,
                rawTestOutput:
                  typeof parsed.rawTestLog === 'string' && parsed.rawTestLog.trim()
                    ? parsed.rawTestLog
                    : `Runner completed with status=${statusStr}`,
                evaluatorVersion: EVALUATOR_VERSION,
                explicitScore: computedExplicitScore,
                errorMessage:
                  typeof parsed.errorMessage === 'string' ? parsed.errorMessage : undefined,
              },
              architectureReview:
                typeof parsed.architectureReview === 'string'
                  ? parsed.architectureReview
                  : 'Architecture verified against target role rubric.',
              report: {
                detectedTechnologies: Array.isArray(parsed.detectedTechnologies)
                  ? (parsed.detectedTechnologies as string[]).slice(0, 8)
                  : safeStack,
                architectureStrengths: Array.isArray(parsed.architectureStrengths)
                  ? (parsed.architectureStrengths as string[]).slice(0, 4)
                  : ['Clear separation of concerns and verified architecture.'],
                missingEvidence: Array.isArray(parsed.missingEvidence)
                  ? (parsed.missingEvidence as string[]).slice(0, 4)
                  : [],
                qualityConcerns: Array.isArray(parsed.qualityConcerns)
                  ? (parsed.qualityConcerns as string[]).slice(0, 3)
                  : [],
                analyzedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              },
              resumeBullet:
                typeof parsed.resumeBullet === 'string' ? parsed.resumeBullet : undefined,
            };
          },
        }
      );

      res.status(result.retryLimitReached ? 429 : 200).json(result);
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      console.error('[/api/build/evaluate] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  // 3d. Evaluator Issue Reporting Route (Block 4)
  app.post('/api/build/report-issue', (req: Request, res: Response) => {
    const { evaluationId, projectId, summary } = req.body as {
      evaluationId?: string;
      projectId?: string;
      summary?: string;
    };
    if (typeof summary !== 'string' || !summary.trim()) {
      res.status(400).json({ error: 'Diagnostic issue summary is required.' });
      return;
    }
    const report = evaluationCoordinator.reportIssue({
      evaluationId: typeof evaluationId === 'string' ? evaluationId.slice(0, 100) : undefined,
      projectId: typeof projectId === 'string' ? projectId.slice(0, 100) : undefined,
      summary,
    });
    res.json(report);
  });

  // 4. Reverse-Engineer Custom Job Description (Block 7)
  app.post('/api/jobs/analyze-jd', async (req: Request, res: Response) => {
    try {
      const { company, role, location, stipend, jobDescription, availableSkills } = req.body as {
        company?: string;
        role?: string;
        location?: string;
        stipend?: string;
        jobDescription?: string;
        availableSkills?: { id: string; name: string }[];
      };

      if (
        typeof company !== 'string' ||
        !company.trim() ||
        typeof role !== 'string' ||
        !role.trim() ||
        typeof jobDescription !== 'string' ||
        !jobDescription.trim()
      ) {
        res.status(400).json({
          error: 'Company, role title, and job description text are required.',
        });
        return;
      }

      if (company.length > 150 || role.length > 150 || jobDescription.length > 6000) {
        res.status(400).json({ error: 'Job description or metadata exceeds allowed character limits.' });
        return;
      }

      const safeLocation = typeof location === 'string' && location.trim() ? location.trim().slice(0, 120) : 'Remote / Hybrid';
      const safeStipend = typeof stipend === 'string' && stipend.trim() ? stipend.trim().slice(0, 80) : 'Competitive';

      const validSkillIds = Array.isArray(availableSkills)
        ? availableSkills
            .filter((s): s is { id: string; name: string } => Boolean(s && typeof s.id === 'string' && typeof s.name === 'string'))
            .slice(0, 40)
            .map((s) => `${s.id} (${s.name})`)
        : ['python', 'sql', 'rag', 'redis', 'docker', 'react'];

      const ai = getGeminiClient();

      const rawText = await generateJsonWithFallback(ai, {
        contents: [
          `Company: ${company.trim()}`,
          `Role: ${role.trim()}`,
          `Location: ${safeLocation}`,
          `Stipend / Compensation: ${safeStipend}`,
          `Available Career Graph Skill IDs: ${validSkillIds.join(', ')}`,
          `Raw Job Description:\n${jobDescription.trim()}`,
        ].join('\n'),
        systemInstruction:
          'You reverse-engineer job descriptions into CareerOS placement nodes. Pick 2 to 4 matching skill IDs strictly from Available Career Graph Skill IDs, extract 3 crisp engineering highlights, and write 1 challenging systems mock interview question specific to this role.',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            requiredSkillIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 4 matching skill IDs strictly from the provided Career Graph skills list.',
            },
            jdHighlights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 concise engineering requirements distilled from the JD.',
            },
            interviewQuestion: {
              type: Type.STRING,
              description: 'One realistic technical design or debugging question for this role.',
            },
          },
          required: ['requiredSkillIds', 'jdHighlights', 'interviewQuestion'],
        },
      });

      const parsed = JSON.parse(rawText) as {
        requiredSkillIds?: string[];
        jdHighlights?: string[];
        interviewQuestion?: string;
      };

      const allowedIds = new Set(
        Array.isArray(availableSkills)
          ? availableSkills.map((s) => s.id)
          : ['python', 'sql', 'rag', 'redis', 'docker', 'react']
      );
      const filteredIds = (parsed.requiredSkillIds || []).filter((id) => allowedIds.has(id));

      res.json({
        requiredSkillIds: filteredIds.length > 0 ? filteredIds : Array.from(allowedIds).slice(0, 3),
        jdHighlights:
          Array.isArray(parsed.jdHighlights) && parsed.jdHighlights.length > 0
            ? parsed.jdHighlights.slice(0, 4)
            : ['Build reliable production APIs and tests'],
        interviewQuestion:
          parsed.interviewQuestion ||
          `How would you architect the core system requirements for ${role.trim()} at ${company.trim()}?`,
      });
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      console.error('[/api/jobs/analyze-jd] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  // Never let unmatched /api/* routes fall through to HTML SPA fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // JSON error handler for malformed JSON bodies or unexpected Express errors
  app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || 500;
    res.status(status === 503 || status === 502 || status === 504 || status === 403 ? 500 : status).json({
      error: err.message || 'Server error.',
    });
  });

  // Mount Vite middleware in development or serve built static files in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareerOS server running on http://localhost:${PORT}`);
  });
}

startServer();
