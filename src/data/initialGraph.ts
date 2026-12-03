import type { CareerGraph } from '../types/careeros';

export const INITIAL_CAREER_GRAPH: CareerGraph = {
  studentName: 'Aarav Sharma',
  studentEmail: 'aarav.sharma@cse.edu.in',
  collegeYear: '2nd Year B.Tech CSE',
  university: 'National Institute of Technology',
  portfolioUrl: 'https://github.com/aarav-sharma',
  isSampleData: true,
  northStarRole: 'AI Backend Engineer',
  roleSimulations: [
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
  ],
  skills: [
    { id: 'python', name: 'Python & FastAPI', category: 'Backend', level: 72, verified: true },
    { id: 'sql', name: 'PostgreSQL & Indexing', category: 'Backend', level: 55, verified: false },
    { id: 'rag', name: 'RAG & Vector Search', category: 'AI/ML', level: 35, verified: false },
    { id: 'redis', name: 'Redis & Caching', category: 'Backend', level: 25, verified: false },
    { id: 'docker', name: 'Docker & CI/CD', category: 'Core CS', level: 40, verified: false },
    { id: 'react', name: 'React & TypeScript', category: 'Frontend', level: 65, verified: true },
  ],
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
      targetSkillId: 'redis',
      skillBoost: 45,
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
    },
    {
      id: 'learn-2',
      title: 'Hybrid Search, Chunking & pgvector Retrieval',
      provider: 'DeepLearning.AI · Micro-Module',
      duration: '90 min',
      targetSkillId: 'rag',
      skillBoost: 40,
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
    },
    {
      id: 'learn-3',
      title: 'PostgreSQL EXPLAIN ANALYZE & Index Tuning',
      provider: 'Postgres Core Docs · Lab',
      duration: '50 min',
      targetSkillId: 'sql',
      skillBoost: 30,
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
    },
    {
      id: 'learn-4',
      title: 'Multi-Stage Docker Builds & GitHub Actions CI',
      provider: 'Cloud Native Patterns',
      duration: '40 min',
      targetSkillId: 'docker',
      skillBoost: 35,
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
      techStack: ['FastAPI', 'pgvector', 'PostgreSQL', 'Python'],
      skillIds: ['python', 'rag', 'sql'],
      verified: false,
      resumeBullet:
        'Engineered CampusGPT using FastAPI and pgvector hybrid search across 500+ academic PDFs, improving top-5 citation recall and cutting p95 retrieval latency by 42%.',
    },
    {
      id: 'proj-2',
      title: 'FlashQueue: Rate-Limited Webhook Relay',
      description:
        'Fault-tolerant webhook processor using Redis Streams, dead-letter queues, and Docker Compose.',
      architectureSpec:
        'Stateless FastAPI ingestor · Redis ZSET per-tenant limiter · Redis Streams consumer group · Exponential backoff worker',
      techStack: ['Python', 'Redis', 'Docker', 'Pytest'],
      skillIds: ['redis', 'docker', 'python'],
      verified: false,
      resumeBullet:
        'Built a fault-tolerant webhook relay sustaining 1,200+ events/sec using Redis Streams, sliding-window rate limiting, and dead-letter retry queues.',
    },
  ],
  opportunities: [
    {
      id: 'opp-1',
      title: 'AI Agents & Systems Hackathon',
      organizer: 'Bengaluru Systems Collective',
      type: 'Hackathon',
      deadline: 'Closes in 6 days',
      prizeOrOutcome: '₹2,50,000 Prize Pool · Fast-Track Interviews',
      requiredSkills: ['python', 'rag'],
      teamNeed: 'Seeking 1 UI/UX Designer + 1 Frontend Engineer',
      matchedPeers: ['Ananya R. (Product UI · 84%)', 'Rohan K. (TypeScript · 79%)'],
      joined: false,
    },
    {
      id: 'opp-2',
      title: 'FastAPI & Pydantic Open-Source Issue Sprint',
      organizer: 'OSS India Maintainers',
      type: 'Open Source',
      deadline: 'Rolling Cohort',
      prizeOrOutcome: 'Maintainer Mentorship · GSoC Readiness Badge',
      requiredSkills: ['python', 'docker'],
      teamNeed: 'Solo mentored PR track',
      matchedPeers: ['Mentor: Vikram S. (Core Contributor)'],
      joined: false,
    },
    {
      id: 'opp-3',
      title: 'BuildFast AI Engineering Fellowship',
      organizer: 'BuildFast Guild',
      type: 'Fellowship',
      deadline: 'Closes in 14 days',
      prizeOrOutcome: '8-Week Production Cohort · Cloud Credits',
      requiredSkills: ['python', 'sql', 'rag'],
      teamNeed: 'Individual systems screening',
      matchedPeers: ['14 peer fellows matched on Backend stack'],
      joined: false,
    },
  ],
  jobs: [
    {
      id: 'job-1',
      company: 'Razorpay',
      role: 'Backend Engineering Intern',
      location: 'Bengaluru · Hybrid',
      stipend: '₹45,000 / mo',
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
      location: 'Bengaluru · Remote',
      stipend: '₹50,000 / mo',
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
      location: 'Bengaluru · On-site',
      stipend: '₹55,000 / mo',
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
        'Career Graph initialized for AI Backend Engineer. Priority skill gaps: Redis & Caching (25%), RAG & Vector Search (35%).',
    },
  ],
};
