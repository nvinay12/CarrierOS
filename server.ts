import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { CareerGraph, ModuleId } from './src/types/careeros.js';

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

      res.json({
        reply: parsed.reply,
        citations: Array.isArray(parsed.citations) ? parsed.citations.slice(0, 4) : undefined,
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
          'You are a Principal Engineer reviewing a student proof-of-work project for CareerOS. Produce a crisp 2-sentence architecture review and a single high-impact, ATS-ready resume bullet point tailored to the student\'s target role.',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            architectureReview: {
              type: Type.STRING,
              description: '2-sentence technical review covering strengths and one production hardening tip.',
            },
            resumeBullet: {
              type: Type.STRING,
              description: 'Single crisp ATS-optimized resume bullet starting with a strong action verb.',
            },
          },
          required: ['architectureReview', 'resumeBullet'],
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
