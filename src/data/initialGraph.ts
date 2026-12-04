import type { CareerGraph, RoleSimulation, SkillNode } from '../types/careeros';

export const ROLE_SIMULATIONS: RoleSimulation[] = [
  {
    role: 'AI Backend Engineer',
    summary: 'Design low-latency inference APIs, RAG pipelines, and distributed data workflows.',
    dayInLife:
      'Profile pgvector query plans, implement Redis rate limiters, evaluate retrieval accuracy, and ship FastAPI services.',
    salaryRange: '₹18L – ₹28L / yr (Full-Time) · ₹45k–₹60k / mo (Intern)',
    entryBarrier: 'Moderate',
    marketDemand: 'High Growth (+38% YoY)',
    prioritySkillIds: ['python', 'sql', 'rag', 'redis', 'docker'],
  },
  {
    role: 'Full-Stack Product Engineer',
    summary: 'Own end-to-end user-facing features from React interfaces down to relational APIs.',
    dayInLife:
      'Ship TypeScript UI flows, optimize PostgreSQL queries, wire streaming LLM endpoints, and monitor product telemetry.',
    salaryRange: '₹15L – ₹25L / yr (Full-Time) · ₹35k–₹55k / mo (Intern)',
    entryBarrier: 'Moderate',
    marketDemand: 'Consistent High Demand',
    prioritySkillIds: ['react', 'python', 'sql', 'docker'],
  },
  {
    role: 'Applied ML Intern',
    summary: 'Build evaluation harnesses, fine-tune embeddings, and productionize model pipelines.',
    dayInLife:
      'Run retrieval benchmarks, curate hard-negative datasets, containerize inference workers, and measure p95 latency.',
    salaryRange: '₹20L – ₹32L / yr (Full-Time) · ₹50k–₹70k / mo (Intern)',
    entryBarrier: 'Selective',
    marketDemand: 'Fast Expanding (+44% YoY)',
    prioritySkillIds: ['python', 'rag', 'sql', 'docker'],
  },
];

export const DEFAULT_SKILLS_CATALOG: SkillNode[] = [
  {
    id: 'python',
    name: 'Python & FastAPI',
    category: 'Backend',
    level: 72,
    verified: true,
    conceptScore: 78,
    appliedScore: 70,
    verifiedScore: 70,
    bestVerifiedScore: 70,
  },
  {
    id: 'sql',
    name: 'PostgreSQL & Indexing',
    category: 'Backend',
    level: 55,
    verified: false,
    conceptScore: 55,
    appliedScore: 55,
    verifiedScore: 0,
  },
  {
    id: 'rag',
    name: 'RAG & Vector Search',
    category: 'AI/ML',
    level: 35,
    verified: false,
    conceptScore: 35,
    appliedScore: 35,
    verifiedScore: 0,
  },
  {
    id: 'redis',
    name: 'Redis & Caching',
    category: 'Backend',
    level: 25,
    verified: false,
    conceptScore: 25,
    appliedScore: 25,
    verifiedScore: 0,
  },
  {
    id: 'docker',
    name: 'Docker & CI/CD',
    category: 'Core CS',
    level: 40,
    verified: false,
    conceptScore: 40,
    appliedScore: 40,
    verifiedScore: 0,
  },
  {
    id: 'react',
    name: 'React & TypeScript',
    category: 'Frontend',
    level: 65,
    verified: true,
    conceptScore: 70,
    appliedScore: 65,
    verifiedScore: 65,
    bestVerifiedScore: 65,
  },
];

export const INITIAL_CAREER_GRAPH: CareerGraph = {
  version: 1,
  studentName: 'Aarav Sharma',
  studentEmail: 'aarav.sharma@cse.edu.in',
  collegeYear: '2nd Year B.Tech CSE',
  university: 'National Institute of Technology',
  portfolioUrl: 'https://github.com/aarav-sharma',
  linkedinUrl: 'https://linkedin.com/in/aarav-sharma-dev',
  achievements: [
    'Finalist — Smart India Hackathon Regional Round (Backend Lead)',
    'Maintained 99.9% uptime across 25k test requests on FastAPI coursework service',
  ],
  isSampleData: true,
  northStarRole: 'AI Backend Engineer',
  roleSimulations: ROLE_SIMULATIONS,
  skills: DEFAULT_SKILLS_CATALOG,
  evaluationHistory: [],
  latestEvaluationSequenceByProject: {},
  roadmap: [
    {
      id: 'rm-1',
      phase: 'Phase 1 · Foundations',
      title: 'Production APIs with FastAPI',
      description: 'Build typed REST APIs, Pydantic schema validation, and async request handling.',
      requiredSkillIds: ['python'],
      dependsOnIds: [],
      status: 'completed',
      estimatedWeeks: 2,
      deliverable: 'Typed OpenAPI service with health checks and integration tests',
    },
    {
      id: 'rm-2',
      phase: 'Phase 2 · Data & Performance',
      title: 'PostgreSQL Modeling & Redis Caching',
      description: 'Master B-Tree indexing, query execution plans, and sliding-window rate limiters.',
      requiredSkillIds: ['sql', 'redis'],
      dependsOnIds: ['rm-1'],
      status: 'active',
      estimatedWeeks: 3,
      deliverable: 'Sub-15ms cached API layer with EXPLAIN ANALYZE verification',
    },
    {
      id: 'rm-3',
      phase: 'Phase 3 · AI Systems',
      title: 'Production RAG & Evaluation Pipelines',
      description:
        'Implement hybrid semantic search with pgvector, citations, and automated eval harnesses.',
      requiredSkillIds: ['rag', 'docker'],
      dependsOnIds: ['rm-2'],
      status: 'locked',
      estimatedWeeks: 4,
      deliverable: 'Containerized RAG microservice with retrieval recall benchmarks',
    },
    {
      id: 'rm-4',
      phase: 'Phase 4 · Full-Stack Integration',
      title: 'Streaming AI Product Interfaces',
      description: 'Connect resilient backend pipelines to interactive TypeScript client surfaces.',
      requiredSkillIds: ['react', 'python'],
      dependsOnIds: ['rm-1'],
      status: 'completed',
      estimatedWeeks: 2,
      deliverable: 'End-to-end streaming client with structured state updates',
    },
  ],
  learningModules: [
    {
      id: 'learn-1',
      title: 'Redis Caching & Sliding-Window Rate Limiting',
      provider: 'ByteByteGo · Systems Lab',
      duration: '45 min',
      difficulty: 'Intermediate',
      recommendedReason:
        'Redis & Caching is your lowest priority skill (25%) blocking Phase 2 milestone unlock.',
      targetSkillId: 'redis',
      skillBoost: 20,
      status: 'Not Started',
      summary:
        'Learn how atomic Sorted Set (ZSET) operations and TTL keys prevent cache stampedes and enforce per-tenant API quotas.',
      keyTakeaways: [
        'Store request timestamps as scores inside a Redis ZSET per tenant key',
        'Prune expired timestamps with ZREMRANGEBYSCORE inside a Lua/MULTI transaction',
        'Use cache-aside with jittered TTLs to avoid thundering-herd DB spikes',
      ],
      completed: false,
      quizQuestion:
        'Which Redis data structure is ideal for an accurate sliding-window API rate limiter?',
      quizOptions: [
        'Simple String with GET / SET',
        'Sorted Set (ZSET) scored by request timestamp',
        'Pub/Sub broadcast channel',
      ],
      correctIndex: 1,
      quizExplanation:
        'A Sorted Set (ZSET) stores each request timestamp as its score, letting you prune expired entries with ZREMRANGEBYSCORE and count remaining hits atomically.',
    },
    {
      id: 'learn-2',
      title: 'Hybrid Search, Chunking & pgvector Retrieval',
      provider: 'DeepLearning.AI · Micro-Module',
      duration: '90 min',
      difficulty: 'Intermediate',
      recommendedReason:
        'Required for AI Backend & Applied ML roles and unlocks Phase 3 RAG system architecture.',
      targetSkillId: 'rag',
      skillBoost: 25,
      status: 'Not Started',
      summary:
        'Combine dense vector similarity with BM25 lexical matching using Reciprocal Rank Fusion (RRF) for higher retrieval precision.',
      keyTakeaways: [
        'Preserve document hierarchy headers during recursive chunking (300–500 tokens)',
        'Fuse HNSW vector cosine rankings with tsvector keyword matches via RRF',
        'Track Recall@5 and Faithfulness before deploying prompt changes',
      ],
      completed: false,
      quizQuestion:
        'Why combine BM25 lexical search with dense vector search in production RAG?',
      quizOptions: [
        'It eliminates the need for chunking documents',
        'It balances exact acronym/ID matching with semantic intent',
        'It reduces database storage requirements to zero',
      ],
      correctIndex: 1,
      quizExplanation:
        'Dense vectors capture paraphrased intent while BM25 catches exact error codes, IDs, and acronyms that embeddings can blur.',
    },
    {
      id: 'learn-3',
      title: 'PostgreSQL EXPLAIN ANALYZE & Index Tuning',
      provider: 'Postgres Core Docs · Lab',
      duration: '50 min',
      difficulty: 'Intermediate',
      recommendedReason:
        'Strengthens database query optimization required across Razorpay and backend tracks.',
      targetSkillId: 'sql',
      skillBoost: 20,
      status: 'Not Started',
      summary:
        'Diagnose sequential scans, design composite B-Tree indexes, and eliminate N+1 query bottlenecks in API handlers.',
      keyTakeaways: [
        'Order composite index columns from highest selectivity equality predicates to range filters',
        'Inspect Buffers & Actual Time in EXPLAIN (ANALYZE, BUFFERS)',
        'Use partial indexes for skewed status columns like active/pending queues',
      ],
      completed: false,
      quizQuestion:
        'What does a Sequential Scan on a 10M-row table with a selective WHERE clause usually indicate?',
      quizOptions: [
        'A missing or non-sargable index on the filter predicate',
        'Optimal B-Tree index-only traversal',
        'Redis write-through cache hit',
      ],
      correctIndex: 0,
      quizExplanation:
        'When a selective query falls back to scanning every row, the planner either lacks an index or a function/cast prevented index usage.',
    },
    {
      id: 'learn-4',
      title: 'Multi-Stage Docker Builds & GitHub Actions CI',
      provider: 'Cloud Native Patterns',
      duration: '40 min',
      difficulty: 'Beginner',
      recommendedReason:
        'Establishes reproducible container delivery needed before deploying AI microservices.',
      targetSkillId: 'docker',
      skillBoost: 20,
      status: 'Not Started',
      summary:
        'Shrink Python and Node production containers by 70% using slim runtime stages and non-root execution.',
      keyTakeaways: [
        'Separate build-time compilers from the final runtime image',
        'Order Dockerfile COPY layers to maximize dependency cache hits',
        'Run automated lint and integration tests in CI before image push',
      ],
      completed: false,
      quizQuestion: 'Why use multi-stage Docker builds for production backend services?',
      quizOptions: [
        'To include source compilers inside the production container',
        'To strip build dependencies and minimize image size & attack surface',
        'To bypass container health checks',
      ],
      correctIndex: 1,
      quizExplanation:
        'Multi-stage builds compile dependencies in an intermediate stage and copy only runtime artifacts to the final slim image.',
    },
  ],
  projects: [
    {
      id: 'proj-1',
      title: 'CampusGPT: Syllabus & PYQ Semantic Search',
      description:
        'FastAPI + pgvector RAG microservice indexing 500+ university PDFs with page-level citation links.',
      architectureSpec:
        'Async FastAPI ingestion pipeline · Recursive PDF chunker · PostgreSQL pgvector HNSW index · Hybrid RRF ranker',
      requirements: [
        'Parse multi-page PDF documents preserving section headers and page numbers',
        'Expose an indexed FastAPI search endpoint returning top-k cited passages',
        'Measure retrieval recall and p95 query latency across at least 20 sample queries',
      ],
      expectedDeliverables: [
        'Public GitHub repository with README architecture diagram & setup steps',
        'Database migration or schema SQL defining pgvector HNSW index',
        'Benchmark note showing latency or top-k citation accuracy',
      ],
      techStack: ['FastAPI', 'pgvector', 'PostgreSQL', 'Python'],
      skillIds: ['python', 'rag', 'sql'],
      workflowStage: 'In Progress',
      checklist: [
        { id: 'c1', label: 'Public repository URL or architecture notes ready', done: false },
        { id: 'c2', label: 'Hybrid search / chunking pipeline implemented', done: false },
        { id: 'c3', label: 'Latency or retrieval benchmark recorded', done: false },
      ],
      verified: false,
      resumeBullet:
        'Engineered CampusGPT using FastAPI and pgvector hybrid search across 500+ academic PDFs, improving top-5 citation recall and cutting p95 retrieval latency by 42%.',
      bulletApproved: true,
      isAiDraftBullet: false,
    },
    {
      id: 'proj-2',
      title: 'FlashQueue: Rate-Limited Webhook Relay',
      description:
        'Fault-tolerant webhook processor using Redis Streams, dead-letter queues, and Docker Compose.',
      architectureSpec:
        'Stateless FastAPI ingestor · Redis ZSET per-tenant limiter · Redis Streams consumer group · Exponential backoff worker',
      requirements: [
        'Enforce sliding-window per-tenant rate limits returning HTTP 429 with Retry-After',
        'Process queued webhook events asynchronously with retry + dead-letter handling',
        'Containerize API + Redis worker stack with Docker Compose health checks',
      ],
      expectedDeliverables: [
        'Working Compose setup and Pytest integration tests covering retries',
        'Lua script or atomic Redis ZSET limiter implementation',
        'Load test summary documenting throughput or p99 overhead',
      ],
      techStack: ['Python', 'Redis', 'Docker', 'Pytest'],
      skillIds: ['redis', 'docker', 'python'],
      workflowStage: 'Idea',
      checklist: [
        { id: 'c1', label: 'Public repository URL or architecture notes ready', done: false },
        { id: 'c2', label: 'Atomic Redis ZSET rate limiter implemented', done: false },
        { id: 'c3', label: 'Docker Compose & retry tests verified', done: false },
      ],
      verified: false,
      resumeBullet:
        'Built a fault-tolerant webhook relay sustaining 1,200+ events/sec using Redis Streams, sliding-window rate limiting, and dead-letter retry queues.',
      bulletApproved: true,
      isAiDraftBullet: false,
    },
  ],
  opportunities: [
    {
      id: 'opp-1',
      title: 'AI Agents & Systems Hackathon',
      organizer: 'Bengaluru Systems Collective',
      type: 'Hackathon',
      source: 'Sample Benchmark Cohort',
      isSample: true,
      lastUpdated: '2026-12-01',
      location: 'Bengaluru',
      workMode: 'Hybrid',
      deadline: 'Dec 10, 2026',
      applicationUrl: 'https://github.com/topics/ai-hackathon',
      prizeOrOutcome: '₹2,50,000 Prize Pool · Fast-Track Interviews',
      requiredSkills: ['python', 'rag'],
      teamNeed: 'Seeking 1 UI/UX Designer + 1 Frontend Engineer',
      matchedPeers: ['Ananya R. (Product UI · 84%)', 'Rohan K. (TypeScript · 79%)'],
      joined: false,
      applicationStatus: 'Not Started',
    },
    {
      id: 'opp-2',
      title: 'FastAPI & Pydantic Open-Source Issue Sprint',
      organizer: 'OSS India Maintainers',
      type: 'Open Source',
      source: 'Sample Benchmark Cohort',
      isSample: true,
      lastUpdated: '2026-11-28',
      location: 'Remote',
      workMode: 'Remote',
      deadline: 'Rolling Cohort',
      applicationUrl: 'https://github.com/fastapi/fastapi/issues',
      prizeOrOutcome: 'Maintainer Mentorship · GSoC Readiness Badge',
      requiredSkills: ['python', 'docker'],
      teamNeed: 'Solo mentored PR track',
      matchedPeers: ['Mentor: Vikram S. (Core Contributor)'],
      joined: false,
      applicationStatus: 'Not Started',
    },
    {
      id: 'opp-3',
      title: 'BuildFast AI Engineering Fellowship',
      organizer: 'BuildFast Guild',
      type: 'Fellowship',
      source: 'Sample Benchmark Cohort',
      isSample: true,
      lastUpdated: '2026-12-02',
      location: 'Remote / India',
      workMode: 'Remote',
      deadline: 'Dec 18, 2026',
      applicationUrl: 'https://github.com/topics/machine-learning',
      prizeOrOutcome: '8-Week Production Cohort · Cloud Credits',
      requiredSkills: ['python', 'sql', 'rag'],
      teamNeed: 'Individual systems screening',
      matchedPeers: ['14 peer fellows matched on Backend stack'],
      joined: false,
      applicationStatus: 'Not Started',
    },
  ],
  jobs: [
    {
      id: 'job-1',
      company: 'Razorpay',
      role: 'Backend Engineering Intern',
      location: 'Bengaluru',
      workMode: 'Hybrid',
      stipend: '₹45,000 / mo',
      source: 'Sample Listing',
      isSample: true,
      lastUpdated: '2026-12-01',
      deadline: 'Dec 20, 2026',
      applicationUrl: 'https://razorpay.com/jobs/',
      applicationStatus: 'Not Started',
      requiredSkillIds: ['python', 'sql', 'redis'],
      jdHighlights: [
        'Build idempotent REST endpoints handling payment state transitions',
        'Design PostgreSQL schemas and optimize high-frequency read paths',
        'Implement Redis-backed rate limiting and distributed locks',
      ],
      applied: false,
      interviewQuestion:
        'How would you design an idempotent payment webhook consumer using PostgreSQL and Redis so duplicate retries never double-charge a user?',
    },
    {
      id: 'job-2',
      company: 'Sarvam AI',
      role: 'Applied AI Engineering Intern',
      location: 'Bengaluru',
      workMode: 'Remote',
      stipend: '₹50,000 / mo',
      source: 'Sample Listing',
      isSample: true,
      lastUpdated: '2026-12-02',
      deadline: 'Dec 24, 2026',
      applicationUrl: 'https://www.sarvam.ai/careers',
      applicationStatus: 'Not Started',
      requiredSkillIds: ['python', 'rag', 'docker'],
      jdHighlights: [
        'Develop multilingual RAG retrieval and reranking services',
        'Build automated evaluation suites for hallucination and latency',
        'Package Python inference services in lightweight Docker containers',
      ],
      applied: false,
      interviewQuestion:
        'Your RAG pipeline retrieves irrelevant chunks for acronym-heavy domain queries. How do you diagnose the bottleneck and fix retrieval quality?',
    },
    {
      id: 'job-3',
      company: 'Postman',
      role: 'Platform Systems Intern',
      location: 'Bengaluru',
      workMode: 'On-site',
      stipend: '₹55,000 / mo',
      source: 'Sample Listing',
      isSample: true,
      lastUpdated: '2026-11-30',
      deadline: 'Jan 05, 2027',
      applicationUrl: 'https://www.postman.com/company/careers/',
      applicationStatus: 'Not Started',
      requiredSkillIds: ['python', 'redis', 'docker', 'react'],
      jdHighlights: [
        'Build scalable API gateway telemetry and tenant quota enforcement',
        'Ship internal developer observability views in TypeScript/React',
        'Maintain containerized CI pipelines with automated regression suites',
      ],
      applied: false,
      interviewQuestion:
        'Explain how you would implement per-tenant API rate limiting across 12 stateless backend instances without adding >2ms p99 overhead.',
    },
  ],
  events: [
    {
      id: 'evt-init',
      timestamp: '09:00',
      sourceModule: 'Career Agent',
      message:
        'Sample workspace loaded for AI Backend Engineer. Priority gaps: Redis & Caching (25%), RAG & Vector Search (35%).',
    },
  ],
};

export function createPersonalCareerGraph(params: {
  studentName: string;
  studentEmail: string;
  collegeYear: string;
  university: string;
  portfolioUrl?: string;
  linkedinUrl?: string;
  northStarRole: string;
  skills: SkillNode[];
  starterProject?: { title: string; description: string; repoUrl?: string; techStack: string[] };
}): CareerGraph {
  const skillMap = Object.fromEntries(params.skills.map((s) => [s.id, s.level]));
  const baseRoadmap = INITIAL_CAREER_GRAPH.roadmap.map((step) => ({ ...step }));
  const ownMet = Object.fromEntries(
    baseRoadmap.map((step) => [
      step.id,
      step.requiredSkillIds.length > 0 &&
        step.requiredSkillIds.every((id) => (skillMap[id] ?? 0) >= 65),
    ])
  );
  const resolved: Record<string, 'completed' | 'active' | 'locked'> = {};
  const resolve = (id: string, seen = new Set<string>()): 'completed' | 'active' | 'locked' => {
    if (resolved[id]) return resolved[id];
    const step = baseRoadmap.find((r) => r.id === id);
    if (!step || seen.has(id)) return 'locked';
    seen.add(id);
    const depsOk = step.dependsOnIds.every((dep) => resolve(dep, seen) === 'completed');
    const st: 'completed' | 'active' | 'locked' = !depsOk
      ? 'locked'
      : ownMet[id]
        ? 'completed'
        : 'active';
    resolved[id] = st;
    return st;
  };
  const roadmap = baseRoadmap.map((s) => ({ ...s, status: resolve(s.id) }));

  const starterProjects = params.starterProject
    ? [
        {
          id: `proj-personal-${Date.now()}`,
          title: params.starterProject.title,
          description: params.starterProject.description,
          architectureSpec: `${params.starterProject.techStack.join(' · ')} implementation`,
          requirements: [
            'Document core architecture and problem solved',
            'Link public repository or technical walkthrough notes',
          ],
          expectedDeliverables: ['Working repository', 'Verified ATS resume bullet'],
          techStack: params.starterProject.techStack,
          skillIds: params.skills.slice(0, 2).map((s) => s.id),
          repoUrl: params.starterProject.repoUrl,
          workflowStage: 'In Progress' as const,
          checklist: [
            {
              id: 'c1',
              label: 'Repository or architecture notes attached',
              done: Boolean(params.starterProject.repoUrl),
            },
            { id: 'c2', label: 'Requirements & test plan reviewed', done: false },
          ],
          verified: false,
          resumeBullet: `Built ${params.starterProject.title} using ${params.starterProject.techStack.join(', ')}.`,
          bulletApproved: false,
          isAiDraftBullet: false,
          custom: true,
        },
      ]
    : [];

  return {
    studentName: params.studentName,
    studentEmail: params.studentEmail,
    collegeYear: params.collegeYear,
    university: params.university,
    portfolioUrl: params.portfolioUrl,
    linkedinUrl: params.linkedinUrl,
    achievements: [],
    isSampleData: false,
    northStarRole: params.northStarRole,
    roleSimulations: ROLE_SIMULATIONS.map((r) => ({ ...r })),
    skills: params.skills,
    roadmap,
    learningModules: INITIAL_CAREER_GRAPH.learningModules.map((m) => ({
      ...m,
      completed: false,
      status: 'Not Started' as const,
    })),
    projects: starterProjects,
    opportunities: INITIAL_CAREER_GRAPH.opportunities.map((o) => ({ ...o, joined: false })),
    jobs: INITIAL_CAREER_GRAPH.jobs.map((j) => ({
      ...j,
      applied: false,
      saved: false,
      applicationStatus: 'Not Started' as const,
    })),
    events: [
      {
        id: `evt-personal-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sourceModule: 'Onboarding',
        message: `Personal Career Graph created for ${params.studentName} targeting ${params.northStarRole}.`,
      },
    ],
  };
}
