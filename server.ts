import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import {
  binarySearchScoreRange,
  LRUCache,
  MaxHeap,
  TaskQueue,
} from './server/engine/dsa';
import { extractTextFromBuffer, MAX_FILE_SIZE_BYTES } from './server/engine/fileParser';
import { buildMLStudioPayload, findSimilarCandidatesKNN } from './server/engine/ml';
import {
  analyzeJobDescription,
  extractResumeProfile,
  parseSmartSearchQuery,
  SparseTfidfVectorizer,
  type SparseVector,
} from './server/engine/nlp';
import { scoreCandidateAgainstJob } from './server/engine/scoring';
import { skillGraph, skillTrie } from './server/engine/skillsCatalog';
import {
  buildDemoResumeText,
  generateId,
  hashPassword,
  sha256,
  store,
  verifyPassword,
} from './server/store';
import {
  DEFAULT_SCORE_WEIGHTS,
  type AuthUser,
  type CandidateRecord,
  type DashboardAnalytics,
  type JobDescription,
  type ReviewStatus,
  type ScreeningReportAnalytics,
  type ScreeningSession,
} from './src/types/domain';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const MAX_SESSION_RESUMES = 1500;

// In-memory active session tokens mapped to userId (never stored in client localStorage)
const activeSessions = new Map<string, { userId: string; expiresAt: number }>();

// Caches for parsed job vectorizers & results (invalidated when job/weights change)
const jobVectorCache = new LRUCache<{ vectorizer: SparseTfidfVectorizer; jobVec: SparseVector }>(64);
const mlPayloadCache = new LRUCache<ReturnType<typeof buildMLStudioPayload>>(16);

// Track per-session timing metrics for honest ETA estimates
const sessionTiming = new Map<string, { durationsMs: number[]; startedBatchAt: number }>();

// Lightweight sliding-window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMin = 180) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path.startsWith('/api/auth') ? 'auth' : 'api'}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > maxPerMin) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and retry.' });
    }
    return next();
  };
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

function sanitizeUser(u: AuthUser & { passwordHash?: string; salt?: string }): AuthUser {
  const { passwordHash: _p, salt: _s, ...safe } = u;
  return safe;
}

function issueToken(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, { userId, expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 7 });
  return token;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const entry = activeSessions.get(token);
  if (!entry || Date.now() > entry.expiresAt) {
    if (entry) activeSessions.delete(token);
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  const user = store.data.users.find((u) => u.id === entry.userId);
  if (!user) {
    return res.status(401).json({ error: 'User account not found.' });
  }
  req.user = sanitizeUser(user);
  return next();
}

function getOrBuildJobVectorizer(job: JobDescription, sessionCandidates: CandidateRecord[]) {
  const cacheKey = `job:${job.id}:v:${sessionCandidates.length}`;
  const cached = jobVectorCache.get(cacheKey);
  if (cached) return cached;

  const vectorizer = new SparseTfidfVectorizer(1500);
  const docs = [job.rawText];
  for (const c of sessionCandidates) {
    if (c.rawTextSnippet) docs.push(c.rawTextSnippet);
  }
  vectorizer.fit(docs);
  const jobVec = vectorizer.transform(job.rawText);
  const bundle = { vectorizer, jobVec };
  jobVectorCache.set(cacheKey, bundle);
  return bundle;
}

function recalcSessionCounts(sessionId: string): ScreeningSession | undefined {
  const session = store.data.sessions.find((s) => s.id === sessionId);
  if (!session) return undefined;
  const list = store.data.candidates.filter((c) => c.sessionId === sessionId);
  session.totalUploaded = list.length;
  session.queued = list.filter((c) => c.processingStatus === 'queued').length;
  session.processing = list.filter((c) => c.processingStatus === 'processing').length;
  session.completed = list.filter((c) => c.processingStatus === 'completed').length;
  session.failed = list.filter((c) => c.processingStatus === 'failed').length;
  session.duplicateCount = list.filter((c) => c.processingStatus === 'duplicate').length;

  const timing = sessionTiming.get(sessionId);
  if (timing && timing.durationsMs.length > 0) {
    const sum = timing.durationsMs.reduce((a, b) => a + b, 0);
    session.avgProcessingMs = Math.max(1, Math.round(sum / timing.durationsMs.length));
  }

  if (session.queued > 0 || session.processing > 0) {
    session.status = 'processing';
    session.completedAt = undefined;
  } else if (session.totalUploaded === 0) {
    session.status = 'idle';
  } else if (session.failed > 0) {
    session.status = 'completed_with_errors';
    session.completedAt = session.completedAt || new Date().toISOString();
  } else {
    session.status = 'completed';
    session.completedAt = session.completedAt || new Date().toISOString();
  }
  return session;
}

function csvSafeCell(val: unknown): string {
  const str = String(val ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

// Asynchronous Producer-Consumer FIFO Processing Queue
interface ResumeQueueTask {
  sessionId: string;
  candidateId: string;
  fileName: string;
  buffer?: Buffer;
  rawText?: string;
}

const resumeQueue = new TaskQueue<ResumeQueueTask>({
  concurrency: 4,
  timeoutMs: 20_000,
  worker: async (task) => {
    const t0 = Date.now();
    const candidate = store.data.candidates.find((c) => c.id === task.candidateId);
    const session = store.data.sessions.find((s) => s.id === task.sessionId);
    const job = session ? store.data.jobs.find((j) => j.id === session.jobId) : undefined;
    if (!candidate || !session || !job) return;

    candidate.processingStatus = 'processing';
    recalcSessionCounts(session.id);

    let extractedText = task.rawText ?? '';
    let fileType = candidate.fileType;
    if (!extractedText && task.buffer) {
      const doc = await extractTextFromBuffer(task.buffer, task.fileName);
      extractedText = doc.text;
      fileType = doc.fileType;
    }

    if (!extractedText.trim()) {
      throw new Error('No readable text found in document.');
    }

    // Content-hash duplicate detection (normalized text fingerprint)
    const contentHash = sha256(extractedText.toLowerCase().replace(/\s+/g, ' ').trim());
    const existingDup = store.data.candidates.find(
      (c) =>
        c.sessionId === session.id &&
        c.id !== candidate.id &&
        c.processingStatus === 'completed' &&
        c.fileHash === contentHash
    );
    candidate.fileHash = contentHash;
    candidate.fileType = fileType;

    if (existingDup) {
      candidate.processingStatus = 'duplicate';
      candidate.isDuplicate = true;
      candidate.duplicateOfId = existingDup.id;
      candidate.errorMessage = `Duplicate content fingerprint matched ${existingDup.resumeFileName}.`;
      recalcSessionCounts(session.id);
      store.persist();
      return;
    }

    const parsed = extractResumeProfile(extractedText, task.fileName);
    const completedInSession = store.data.candidates.filter(
      (c) => c.sessionId === session.id && c.processingStatus === 'completed'
    );
    const { vectorizer, jobVec } = getOrBuildJobVectorizer(job, [
      ...completedInSession,
      { ...candidate, rawTextSnippet: parsed.rawTextSnippet } as CandidateRecord,
    ]);
    const score = scoreCandidateAgainstJob(parsed, job, jobVec, vectorizer);

    Object.assign(candidate, parsed, {
      score,
      processingStatus: 'completed' as const,
      errorMessage: undefined,
      processedAt: new Date().toISOString(),
    });

    const elapsed = Math.max(1, Date.now() - t0);
    let timing = sessionTiming.get(session.id);
    if (!timing) {
      timing = { durationsMs: [], startedBatchAt: Date.now() };
      sessionTiming.set(session.id, timing);
    }
    timing.durationsMs.push(elapsed);
    if (timing.durationsMs.length > 200) timing.durationsMs.shift();

    mlPayloadCache.invalidateByPrefix(session.id);
    recalcSessionCounts(session.id);
    store.persist();
  },
  onError: (task, err) => {
    const candidate = store.data.candidates.find((c) => c.id === task.payload.candidateId);
    if (candidate) {
      candidate.processingStatus = 'failed';
      candidate.errorMessage = err instanceof Error ? err.message : 'Document extraction failed.';
      candidate.qualityAlerts = [candidate.errorMessage];
      candidate.processedAt = new Date().toISOString();
    }
    recalcSessionCounts(task.payload.sessionId);
    store.persist();
  },
});

// Zod validation schemas
const weightsSchema = z.object({
  mandatorySkills: z.number().min(0).max(100),
  preferredSkills: z.number().min(0).max(100),
  semanticSimilarity: z.number().min(0).max(100),
  experience: z.number().min(0).max(100),
  education: z.number().min(0).max(100),
  projectsAndCerts: z.number().min(0).max(100),
});

const jobSchema = z.object({
  title: z.string().min(2).max(120),
  company: z.string().min(1).max(120),
  category: z.string().min(2).max(80),
  rawText: z.string().min(20).max(30000),
  minExperienceYears: z.number().min(0).max(40).default(2),
  requiredEducation: z.string().min(2).max(80).default("Bachelor's Degree"),
  mandatorySkills: z.array(z.string().min(1).max(60)).default([]),
  preferredSkills: z.array(z.string().min(1).max(60)).default([]),
  certifications: z.array(z.string().min(1).max(100)).default([]),
  responsibilities: z.array(z.string().max(400)).default([]),
  technicalCompetencies: z.array(z.string().max(80)).default([]),
  softSkills: z.array(z.string().max(60)).default([]),
  weights: weightsSchema.optional(),
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 50, // Chunked uploads up to 50 files per request
  },
});

function maskCandidateForFairScreening(c: CandidateRecord, rank: number): CandidateRecord {
  const redactText = (text: string): string => {
    let out = text || '';
    if (c.email) out = out.replaceAll(c.email, '[email hidden]');
    if (c.phone) out = out.replaceAll(c.phone, '[phone hidden]');
    if (c.location) out = out.replaceAll(c.location, '[location hidden]');
    if (c.name && c.name.length >= 3) {
      const escaped = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(escaped, 'gi'), `Candidate #${rank}`);
    }
    out = out.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email hidden]');
    out = out.replace(/(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}/g, '[phone hidden]');
    return out;
  };

  return {
    ...c,
    name: `Candidate #${rank}`,
    email: 'hidden@fair-screening.local',
    phone: 'Hidden',
    location: 'Hidden',
    summary: redactText(c.summary),
    rawTextSnippet: redactText(c.rawTextSnippet),
    evidence: c.evidence.map((ev) => ({ ...ev, evidence: redactText(ev.evidence) })),
    resumeFileName: `resume_${rank}.${c.fileType || 'pdf'}`,
  };
}

function rankCandidatesForSession(sessionId: string): CandidateRecord[] {
  const list = store.data.candidates.filter((c) => c.sessionId === sessionId);
  const completed = list.filter((c) => c.processingStatus === 'completed');
  const others = list.filter((c) => c.processingStatus !== 'completed');

  // Efficient sorting (TimSort/MergeSort under V8)
  completed.sort((a, b) => {
    if (b.score.overall !== a.score.overall) return b.score.overall - a.score.overall;
    if (b.score.mandatorySkills !== a.score.mandatorySkills) return b.score.mandatorySkills - a.score.mandatorySkills;
    return a.name.localeCompare(b.name);
  });

  completed.forEach((c, idx) => {
    c.rank = idx + 1;
  });
  others.forEach((c) => {
    c.rank = undefined;
  });

  return [...completed, ...others];
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', rateLimit(240));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', queuePending: resumeQueue.pending, queueRunning: resumeQueue.running });
  });

  // ================= AUTH =================
  app.post('/api/auth/register', rateLimit(30), (req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(80),
      email: z.string().email().max(120),
      password: z.string().min(6).max(100),
      organization: z.string().min(2).max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide valid name, email, and a password (min 6 characters).' });
    }
    const emailLower = parsed.data.email.toLowerCase();
    if (store.data.users.some((u) => u.email.toLowerCase() === emailLower)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const { hash, salt } = hashPassword(parsed.data.password);
    const newUser = {
      id: generateId('usr'),
      name: parsed.data.name.trim(),
      email: emailLower,
      role: 'recruiter' as const,
      organization: parsed.data.organization?.trim() || 'Independent Team',
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    };
    store.data.users.push(newUser);
    store.addAudit({
      actor: newUser.name,
      action: 'Registered Account',
      targetType: 'auth',
      targetId: newUser.id,
      details: `Created recruiter account (${newUser.organization}).`,
    });
    store.persist();

    const token = issueToken(newUser.id);
    return res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  app.post('/api/auth/login', rateLimit(30), (req, res) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid email and password.' });
    }
    const user = store.data.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
    if (!user || user.isDemo || !verifyPassword(parsed.data.password, user.passwordHash, user.salt)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = issueToken(user.id);
    return res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/demo', (_req, res) => {
    const demoUser = store.data.users.find((u) => u.isDemo) || store.data.users[0];
    const token = issueToken(demoUser.id);
    return res.json({ token, user: sanitizeUser(demoUser) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  // ================= DASHBOARD ANALYTICS =================
  app.get('/api/analytics/dashboard', requireAuth, (_req, res) => {
    const sessions = store.data.sessions.slice().sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    const totalResumesProcessed = sessions.reduce((s, x) => s + x.completed, 0);
    const totalShortlisted = store.data.candidates.filter((c) => c.reviewStatus === 'shortlisted').length;
    const avgMs =
      sessions.length > 0
        ? sessions.reduce((s, x) => s + x.avgProcessingMs, 0) / sessions.length
        : 0;

    // Build honest activity timeline from stored sessions & candidate dates
    const bucketMap = new Map<string, { processed: number; shortlisted: number }>();
    for (const c of store.data.candidates) {
      if (c.processingStatus !== 'completed') continue;
      const day = c.processedAt.slice(5, 10); // MM-DD
      const prev = bucketMap.get(day) ?? { processed: 0, shortlisted: 0 };
      prev.processed += 1;
      if (c.reviewStatus === 'shortlisted') prev.shortlisted += 1;
      bucketMap.set(day, prev);
    }
    const activityTimeline = Array.from(bucketMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7)
      .map(([label, counts]) => ({ label, ...counts }));

    // Use MaxHeap for Top-K candidate retrieval across all completed candidates
    const completed = store.data.candidates.filter((c) => c.processingStatus === 'completed');
    const topFive = MaxHeap.topK(completed, 6, (c) => c.score.overall);
    const jobTitleById = new Map(store.data.jobs.map((j) => [j.id, j.title]));

    const payload: DashboardAnalytics = {
      totalSessions: sessions.length,
      totalResumesProcessed,
      totalShortlisted,
      avgProcessingTimeSec: Number((avgMs / 1000).toFixed(2)),
      activityTimeline,
      recentSessions: sessions.slice(0, 6),
      savedJobs: store.data.jobs.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      topCandidates: topFive.map((c) => ({ ...c, jobTitle: jobTitleById.get(c.jobId) || 'Role' })),
      recentAudit: store.data.auditLogs.slice(0, 8),
    };
    res.json(payload);
  });

  // ================= JOBS & JD NLP =================
  app.post('/api/jobs/analyze', requireAuth, (req, res) => {
    const schema = z.object({ rawText: z.string().min(10).max(30000) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please paste a job description (at least 10 characters).' });
    }
    return res.json(analyzeJobDescription(parsed.data.rawText));
  });

  app.get('/api/jobs', requireAuth, (_req, res) => {
    const sorted = store.data.jobs.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ jobs: sorted });
  });

  app.post('/api/jobs', requireAuth, (req: AuthedRequest, res) => {
    const parsed = jobSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid job description fields.', details: parsed.error.flatten() });
    }
    const now = new Date().toISOString();
    const job: JobDescription = {
      id: generateId('job'),
      ownerId: req.user!.id,
      ...parsed.data,
      weights: parsed.data.weights ?? { ...DEFAULT_SCORE_WEIGHTS },
      createdAt: now,
      updatedAt: now,
    };
    store.data.jobs.unshift(job);
    store.addAudit({
      actor: req.user!.name,
      action: 'Created Job Description',
      targetType: 'job',
      targetId: job.id,
      details: `Saved "${job.title}" (${job.mandatorySkills.length} mandatory, ${job.preferredSkills.length} preferred skills).`,
    });
    store.persist();
    res.status(201).json({ job });
  });

  app.put('/api/jobs/:id', requireAuth, (req: AuthedRequest, res) => {
    const job = store.data.jobs.find((j) => j.id === req.params.id);
    if (!job) return res.status(404).json({ error: 'Job description not found.' });
    const parsed = jobSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid update payload.' });

    Object.assign(job, parsed.data, { updatedAt: new Date().toISOString() });
    jobVectorCache.invalidateByPrefix(`job:${job.id}`);

    // Re-score all sessions tied to this job cleanly
    for (const s of store.data.sessions.filter((x) => x.jobId === job.id)) {
      const list = store.data.candidates.filter((c) => c.sessionId === s.id && c.processingStatus === 'completed');
      const { vectorizer, jobVec } = getOrBuildJobVectorizer(job, list);
      for (const c of list) {
        c.score = scoreCandidateAgainstJob(c, job, jobVec, vectorizer);
      }
      s.weightsSnapshot = { ...job.weights };
      mlPayloadCache.invalidateByPrefix(s.id);
    }

    store.addAudit({
      actor: req.user!.name,
      action: 'Updated Job Requirements',
      targetType: 'job',
      targetId: job.id,
      details: `Updated "${job.title}" and re-scored linked screening sessions.`,
    });
    store.persist();
    res.json({ job });
  });

  app.delete('/api/jobs/:id', requireAuth, (req: AuthedRequest, res) => {
    const idx = store.data.jobs.findIndex((j) => j.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Job not found.' });
    const [removed] = store.data.jobs.splice(idx, 1);
    jobVectorCache.invalidateByPrefix(`job:${removed.id}`);
    store.addAudit({
      actor: req.user!.name,
      action: 'Deleted Job Description',
      targetType: 'job',
      targetId: removed.id,
      details: `Removed job "${removed.title}".`,
    });
    store.persist();
    res.json({ deleted: true });
  });

  // ================= SCREENING SESSIONS =================
  app.get('/api/screenings', requireAuth, (_req, res) => {
    const sessions = store.data.sessions
      .map((s) => recalcSessionCounts(s.id) || s)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    res.json({ sessions });
  });

  app.post('/api/screenings', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      jobId: z.string().min(1),
      name: z.string().min(2).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please select a job and enter a batch name.' });
    const job = store.data.jobs.find((j) => j.id === parsed.data.jobId);
    if (!job) return res.status(404).json({ error: 'Selected job description not found.' });

    const session: ScreeningSession = {
      id: generateId('scr'),
      jobId: job.id,
      jobTitle: job.title,
      company: job.company,
      ownerId: req.user!.id,
      name: parsed.data.name.trim(),
      status: 'idle',
      isDemo: false,
      maxCapacity: MAX_SESSION_RESUMES,
      totalUploaded: 0,
      queued: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      duplicateCount: 0,
      avgProcessingMs: 0,
      startedAt: new Date().toISOString(),
      weightsSnapshot: { ...job.weights },
      modelVersion: 'nlp-tfidf-v1.0',
    };
    store.data.sessions.unshift(session);
    store.addAudit({
      actor: req.user!.name,
      action: 'Created Screening Session',
      targetType: 'screening',
      targetId: session.id,
      details: `Created "${session.name}" for role "${job.title}" (capacity ${MAX_SESSION_RESUMES}).`,
    });
    store.persist();
    res.status(201).json({ session });
  });

  app.delete('/api/screenings/:id', requireAuth, (req: AuthedRequest, res) => {
    const idx = store.data.sessions.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Screening session not found.' });
    const [removed] = store.data.sessions.splice(idx, 1);
    store.data.candidates = store.data.candidates.filter((c) => c.sessionId !== removed.id);
    mlPayloadCache.invalidateByPrefix(removed.id);
    store.addAudit({
      actor: req.user!.name,
      action: 'Deleted Screening Batch',
      targetType: 'screening',
      targetId: removed.id,
      details: `Deleted batch "${removed.name}" and its candidate records per retention control.`,
    });
    store.persist();
    res.json({ deleted: true });
  });

  // Live recruiter-controlled weight adjustment
  app.post('/api/screenings/:id/weights', requireAuth, (req: AuthedRequest, res) => {
    const session = store.data.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'Screening session not found.' });
    const job = store.data.jobs.find((j) => j.id === session.jobId);
    if (!job) return res.status(404).json({ error: 'Linked job description not found.' });

    const parsed = weightsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid scoring weights.' });

    job.weights = parsed.data;
    session.weightsSnapshot = { ...parsed.data };
    jobVectorCache.invalidateByPrefix(`job:${job.id}`);
    mlPayloadCache.invalidateByPrefix(session.id);

    const list = store.data.candidates.filter((c) => c.sessionId === session.id && c.processingStatus === 'completed');
    const { vectorizer, jobVec } = getOrBuildJobVectorizer(job, list);
    for (const c of list) {
      c.score = scoreCandidateAgainstJob(c, job, jobVec, vectorizer);
    }
    rankCandidatesForSession(session.id);

    store.addAudit({
      actor: req.user!.name,
      action: 'Updated Scoring Weights',
      targetType: 'weights',
      targetId: session.id,
      details: `Re-scored ${list.length} candidates (Mandatory ${parsed.data.mandatorySkills}%, Preferred ${parsed.data.preferredSkills}%, Semantic ${parsed.data.semanticSimilarity}%, Exp ${parsed.data.experience}%).`,
    });
    store.persist();
    res.json({ session, weights: parsed.data, rescoredCount: list.length });
  });

  // Chunked Bulk Upload Endpoint (enqueues into FIFO async worker pool)
  app.post('/api/screenings/:id/upload', requireAuth, upload.array('files', 50), (req: AuthedRequest, res) => {
    const session = store.data.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'Screening session not found.' });
    const job = store.data.jobs.find((j) => j.id === session.jobId);
    if (!job) return res.status(404).json({ error: 'Linked job description not found.' });

    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'No resume files received in this chunk.' });
    }

    const existingCount = store.data.candidates.filter((c) => c.sessionId === session.id).length;
    if (existingCount + files.length > MAX_SESSION_RESUMES) {
      return res.status(400).json({
        error: `Batch limit exceeded. Maximum ${MAX_SESSION_RESUMES} resumes allowed per screening session.`,
      });
    }

    const accepted: Array<{ id: string; fileName: string; status: string }> = [];
    const duplicates: Array<{ fileName: string; reason: string }> = [];
    const existingHashes = new Set(
      store.data.candidates.filter((c) => c.sessionId === session.id).map((c) => c.fileHash)
    );

    if (!sessionTiming.has(session.id)) {
      sessionTiming.set(session.id, { durationsMs: [], startedBatchAt: Date.now() });
    }

    for (const file of files) {
      const safeName = path.basename(file.originalname || 'resume.pdf').replace(/[^\w.\- ]/g, '_');
      const fileHash = sha256(file.buffer);
      const ext = path.extname(safeName).replace('.', '').toLowerCase() || 'pdf';
      const candId = generateId('cand');

      const baseRecord: CandidateRecord = {
        id: candId,
        sessionId: session.id,
        jobId: job.id,
        resumeFileName: safeName,
        fileType: ext,
        fileHash,
        processingStatus: 'queued',
        name: safeName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        email: '',
        phone: '',
        location: '',
        summary: '',
        totalExperienceYears: 0,
        educationLevel: 0,
        educationLabel: 'Not specified',
        skills: [],
        certifications: [],
        experience: [],
        education: [],
        projects: [],
        achievements: [],
        extractionConfidence: 0,
        qualityAlerts: [],
        evidence: [],
        score: {
          overall: 0,
          mandatorySkills: 0,
          preferredSkills: 0,
          semanticSimilarity: 0,
          experience: 0,
          education: 0,
          projectsAndCerts: 0,
          mandatoryMetCount: 0,
          mandatoryTotalCount: job.mandatorySkills.length,
          missingMandatory: job.mandatorySkills,
          missingPreferred: job.preferredSkills,
          matchedMandatory: [],
          matchedPreferred: [],
          inferredMatches: [],
          explanation: ['Queued for extraction and NLP analysis.'],
          hasMandatoryGap: true,
        },
        rawTextSnippet: '',
        reviewStatus: 'unreviewed',
        recruiterNotes: '',
        feedback: [],
        processedAt: new Date().toISOString(),
      };

      if (existingHashes.has(fileHash)) {
        baseRecord.processingStatus = 'duplicate';
        baseRecord.isDuplicate = true;
        baseRecord.errorMessage = 'Duplicate binary file hash already present in this session.';
        store.data.candidates.push(baseRecord);
        duplicates.push({ fileName: safeName, reason: 'Duplicate SHA-256 hash' });
        accepted.push({ id: candId, fileName: safeName, status: 'duplicate' });
        continue;
      }

      existingHashes.add(fileHash);
      store.data.candidates.push(baseRecord);
      resumeQueue.enqueue(candId, {
        sessionId: session.id,
        candidateId: candId,
        fileName: safeName,
        buffer: file.buffer,
      });
      accepted.push({ id: candId, fileName: safeName, status: 'queued' });
    }

    recalcSessionCounts(session.id);
    store.addAudit({
      actor: req.user!.name,
      action: 'Uploaded Resume Chunk',
      targetType: 'screening',
      targetId: session.id,
      details: `Received ${files.length} files (${duplicates.length} duplicate skipped, ${files.length - duplicates.length} queued).`,
    });
    store.persist();

    res.status(202).json({
      session: recalcSessionCounts(session.id),
      accepted,
      duplicates,
    });
  });

  // Clearly labeled Demo Batch Generator to exercise the real async FIFO queue
  app.post('/api/screenings/:id/demo-batch', requireAuth, (req: AuthedRequest, res) => {
    const session = store.data.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'Screening session not found.' });
    const job = store.data.jobs.find((j) => j.id === session.jobId);
    if (!job) return res.status(404).json({ error: 'Job not found.' });

    const schema = z.object({ count: z.number().int().min(5).max(150).default(25) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Choose between 5 and 150 sample resumes.' });

    const existingCount = store.data.candidates.filter((c) => c.sessionId === session.id).length;
    const toAdd = Math.min(parsed.data.count, MAX_SESSION_RESUMES - existingCount);
    if (toAdd <= 0) {
      return res.status(400).json({ error: `Session already reached the ${MAX_SESSION_RESUMES}-resume limit.` });
    }

    session.isDemo = true;
    sessionTiming.set(session.id, { durationsMs: [], startedBatchAt: Date.now() });

    for (let i = 0; i < toAdd; i += 1) {
      const sample = buildDemoResumeText(existingCount + i + 3, job.category);
      const candId = generateId('cand');
      store.data.candidates.push({
        id: candId,
        sessionId: session.id,
        jobId: job.id,
        resumeFileName: sample.fileName,
        fileType: i % 2 === 0 ? 'pdf' : 'docx',
        fileHash: sha256(sample.text),
        processingStatus: 'queued',
        name: sample.fileName.replace(/\.txt$/i, '').replace(/_/g, ' '),
        email: '',
        phone: '',
        location: '',
        summary: '',
        totalExperienceYears: 0,
        educationLevel: 0,
        educationLabel: 'Not specified',
        skills: [],
        certifications: [],
        experience: [],
        education: [],
        projects: [],
        achievements: [],
        extractionConfidence: 0,
        qualityAlerts: [],
        evidence: [],
        score: {
          overall: 0,
          mandatorySkills: 0,
          preferredSkills: 0,
          semanticSimilarity: 0,
          experience: 0,
          education: 0,
          projectsAndCerts: 0,
          mandatoryMetCount: 0,
          mandatoryTotalCount: job.mandatorySkills.length,
          missingMandatory: job.mandatorySkills,
          missingPreferred: job.preferredSkills,
          matchedMandatory: [],
          matchedPreferred: [],
          inferredMatches: [],
          explanation: ['Queued for extraction and NLP analysis.'],
          hasMandatoryGap: true,
        },
        rawTextSnippet: '',
        reviewStatus: 'unreviewed',
        recruiterNotes: '',
        feedback: [],
        isDemoData: true,
        processedAt: new Date().toISOString(),
      });

      // Stagger slightly only to let UI observe real FIFO progression if large batch
      resumeQueue.enqueue(candId, {
        sessionId: session.id,
        candidateId: candId,
        fileName: sample.fileName,
        rawText: sample.text,
      });
    }

    store.addAudit({
      actor: req.user!.name,
      action: 'Enqueued Demo Resume Batch',
      targetType: 'screening',
      targetId: session.id,
      details: `Added ${toAdd} clearly-labeled sample resumes into async FIFO processing queue.`,
    });
    store.persist();

    res.status(202).json({ session: recalcSessionCounts(session.id), enqueued: toAdd });
  });

  app.get('/api/screenings/:id/status', requireAuth, (req, res) => {
    const session = recalcSessionCounts(req.params.id);
    if (!session) return res.status(404).json({ error: 'Screening session not found.' });

    const remaining = session.queued + session.processing;
    const processedOrDone = session.completed + session.failed + session.duplicateCount;
    const progressPct =
      session.totalUploaded === 0 ? 0 : Math.min(100, Math.round((processedOrDone / session.totalUploaded) * 100));

    const estimatedSecondsRemaining =
      remaining > 0 && session.avgProcessingMs > 0
        ? Math.max(1, Math.ceil((remaining * session.avgProcessingMs) / (4 * 1000)))
        : null;

    const failedFiles = store.data.candidates
      .filter((c) => c.sessionId === session.id && c.processingStatus === 'failed')
      .map((c) => ({ id: c.id, fileName: c.resumeFileName, errorMessage: c.errorMessage || 'Unknown error' }));

    res.json({
      session,
      remaining,
      progressPct,
      estimatedSecondsRemaining,
      failedFiles,
      queuePending: resumeQueue.pending,
      queueRunning: resumeQueue.running,
    });
  });

  // Server-side paginated, sortable, filterable ranking endpoint + Smart Search + Binary Search range
  app.get('/api/screenings/:id/results', requireAuth, (req, res) => {
    const session = store.data.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'Screening session not found.' });

    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));
    const sortBy = String(req.query.sortBy || 'rank');
    const sortDir = String(req.query.sortDir || 'asc') === 'desc' ? -1 : 1;
    const fairMode = String(req.query.fairMode || 'false') === 'true';
    const rawSearch = String(req.query.search || '').trim();
    const smartQuery = String(req.query.smartQuery || '').trim();
    const minScoreParam = req.query.minScore !== undefined && req.query.minScore !== '' ? Number(req.query.minScore) : undefined;
    const maxScoreParam = req.query.maxScore !== undefined && req.query.maxScore !== '' ? Number(req.query.maxScore) : undefined;
    const minExpParam = req.query.minExperience !== undefined && req.query.minExperience !== '' ? Number(req.query.minExperience) : undefined;
    const minEduParam = req.query.minEducation !== undefined && req.query.minEducation !== '' ? Number(req.query.minEducation) : undefined;
    const skillFilter = String(req.query.skill || '').trim();
    const certFilter = String(req.query.certification || '').trim();
    const reviewStatus = String(req.query.reviewStatus || '').trim();
    const processingStatus = String(req.query.processingStatus || '').trim();
    const onlyMandatoryGap = String(req.query.mandatoryGap || '').trim();

    let appliedSmartFilters = smartQuery ? parseSmartSearchQuery(smartQuery) : null;
    let items = rankCandidatesForSession(session.id);

    // Apply Binary Search score range filter on sorted completed candidates when range is supplied
    const effectiveMinScore = appliedSmartFilters?.minScore ?? minScoreParam;
    if (effectiveMinScore !== undefined || maxScoreParam !== undefined) {
      const completedAsc = items
        .filter((c) => c.processingStatus === 'completed')
        .sort((a, b) => a.score.overall - b.score.overall);
      const ranged = binarySearchScoreRange(
        completedAsc,
        effectiveMinScore ?? 0,
        maxScoreParam ?? 100,
        (c) => c.score.overall
      );
      items = ranged;
    }

    if (processingStatus) {
      items = items.filter((c) => c.processingStatus === processingStatus);
    }
    const effectiveReview = appliedSmartFilters?.status ?? (reviewStatus as ReviewStatus | '');
    if (effectiveReview) {
      items = items.filter((c) => c.reviewStatus === effectiveReview);
    }
    const effectiveMinExp = appliedSmartFilters?.minExperience ?? minExpParam;
    if (effectiveMinExp !== undefined) {
      items = items.filter((c) => c.totalExperienceYears >= effectiveMinExp);
    }
    const effectiveMinEdu = appliedSmartFilters?.educationLevel ?? minEduParam;
    if (effectiveMinEdu !== undefined) {
      items = items.filter((c) => c.educationLevel >= effectiveMinEdu);
    }
    if (skillFilter) {
      const sk = skillFilter.toLowerCase();
      items = items.filter((c) => c.skills.some((s) => s.name.toLowerCase().includes(sk)));
    }
    if (appliedSmartFilters && appliedSmartFilters.skills.length > 0) {
      items = items.filter((c) =>
        appliedSmartFilters!.skills.every((reqSkill) =>
          c.skills.some((s) => s.name.toLowerCase() === reqSkill.toLowerCase())
        )
      );
    }
    if (certFilter) {
      const cf = certFilter.toLowerCase();
      items = items.filter((c) => c.certifications.some((cert) => cert.toLowerCase().includes(cf)));
    }
    if (appliedSmartFilters && appliedSmartFilters.certifications.length > 0) {
      items = items.filter((c) =>
        appliedSmartFilters!.certifications.every((rc) =>
          c.certifications.some((cc) => cc.toLowerCase().includes(rc.toLowerCase()))
        )
      );
    }
    if (onlyMandatoryGap === 'true' || appliedSmartFilters?.hasMandatoryGap === true) {
      items = items.filter((c) => c.score.hasMandatoryGap);
    } else if (onlyMandatoryGap === 'false' || appliedSmartFilters?.hasMandatoryGap === false) {
      items = items.filter((c) => !c.score.hasMandatoryGap);
    }

    if (rawSearch) {
      const q = rawSearch.toLowerCase();
      items = items.filter(
        (c) =>
          (!fairMode && c.name.toLowerCase().includes(q)) ||
          (!fairMode && c.email.toLowerCase().includes(q)) ||
          c.skills.some((s) => s.name.toLowerCase().includes(q)) ||
          c.resumeFileName.toLowerCase().includes(q)
      );
    }

    items.sort((a, b) => {
      switch (sortBy) {
        case 'score':
          return (a.score.overall - b.score.overall) * sortDir;
        case 'skills':
          return (a.score.mandatorySkills - b.score.mandatorySkills) * sortDir;
        case 'experience':
          return (a.totalExperienceYears - b.totalExperienceYears) * sortDir;
        case 'education':
          return (a.educationLevel - b.educationLevel) * sortDir;
        case 'projects':
          return (a.projects.length - b.projects.length) * sortDir;
        case 'name':
          return a.name.localeCompare(b.name) * sortDir;
        default: {
          const ra = a.rank ?? 99999;
          const rb = b.rank ?? 99999;
          return (ra - rb) * sortDir;
        }
      }
    });

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const sliced = items
      .slice((page - 1) * pageSize, page * pageSize)
      .map((c, idx) => (fairMode ? maskCandidateForFairScreening(c, c.rank ?? idx + 1) : c));

    const job = store.data.jobs.find((j) => j.id === session.jobId);

    res.json({
      session: recalcSessionCounts(session.id),
      job,
      candidates: sliced,
      pagination: { page, pageSize, total, totalPages },
      appliedSmartFilters,
    });
  });

  // Side-by-side comparison (up to 5 candidates)
  app.get('/api/screenings/:id/compare', requireAuth, (req, res) => {
    const session = store.data.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'Screening session not found.' });
    const ids = String(req.query.ids || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 5);
    const fairMode = String(req.query.fairMode || 'false') === 'true';

    rankCandidatesForSession(session.id);
    const selected = store.data.candidates
      .filter((c) => c.sessionId === session.id && (ids.length ? ids.includes(c.id) : c.processingStatus === 'completed'))
      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
      .slice(0, 5)
      .map((c, idx) => (fairMode ? maskCandidateForFairScreening(c, c.rank ?? idx + 1) : c));

    const job = store.data.jobs.find((j) => j.id === session.jobId);
    res.json({ job, candidates: selected });
  });

  // Export CSV / real Excel XLSX
  app.get('/api/screenings/:id/export', requireAuth, (req: AuthedRequest, res) => {
    const session = store.data.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'Screening session not found.' });
    const format = String(req.query.format || 'csv').toLowerCase();
    const fairMode = String(req.query.fairMode || 'false') === 'true';

    const ranked = rankCandidatesForSession(session.id).filter((c) => c.processingStatus === 'completed');
    const rows = ranked.map((c, i) => ({
      Rank: c.rank ?? i + 1,
      Candidate: fairMode ? `Candidate #${c.rank ?? i + 1}` : c.name,
      Email: fairMode ? 'Hidden' : c.email,
      OverallScore: c.score.overall,
      MandatorySkillsScore: c.score.mandatorySkills,
      PreferredSkillsScore: c.score.preferredSkills,
      SemanticSimilarity: c.score.semanticSimilarity,
      ExperienceYears: c.totalExperienceYears,
      Education: c.educationLabel,
      MissingMandatory: c.score.missingMandatory.join('; '),
      ReviewStatus: c.reviewStatus,
      Notes: c.recruiterNotes,
    }));

    store.addAudit({
      actor: req.user!.name,
      action: `Exported Report (${format.toUpperCase()})`,
      targetType: 'export',
      targetId: session.id,
      details: `Exported ${rows.length} candidate records from "${session.name}"${fairMode ? ' (Fair Screening Mode)' : ''}.`,
    });

    if (format === 'xlsx') {
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Candidate Rankings');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="talentlens-${session.id}.xlsx"`);
      return res.send(buf);
    }

    const headers = Object.keys(rows[0] || { Rank: '', Candidate: '', OverallScore: '' });
    const csvLines = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => csvSafeCell((r as Record<string, unknown>)[h])).join(',')),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="talentlens-${session.id}.csv"`);
    return res.send(csvLines.join('\n'));
  });

  // Reports & Analytics for a screening session
  app.get('/api/screenings/:id/reports', requireAuth, (req, res) => {
    const session = store.data.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'Screening session not found.' });
    const job = store.data.jobs.find((j) => j.id === session.jobId);
    const all = store.data.candidates.filter((c) => c.sessionId === session.id);
    const completed = all.filter((c) => c.processingStatus === 'completed');

    const bins = [
      { range: '0–39', min: 0, max: 39, count: 0 },
      { range: '40–59', min: 40, max: 59, count: 0 },
      { range: '60–74', min: 60, max: 74, count: 0 },
      { range: '75–89', min: 75, max: 89, count: 0 },
      { range: '90–100', min: 90, max: 100, count: 0 },
    ];
    for (const c of completed) {
      const b = bins.find((x) => c.score.overall >= x.min && c.score.overall <= x.max);
      if (b) b.count += 1;
    }

    const skillCounts = new Map<string, number>();
    const missingCounts = new Map<string, { count: number; priority: 'Mandatory' | 'Preferred' }>();
    const expBuckets = new Map<string, number>([
      ['0–1 yrs', 0],
      ['2–3 yrs', 0],
      ['4–6 yrs', 0],
      ['7+ yrs', 0],
    ]);
    const eduCounts = new Map<string, number>();
    const mandSet = new Set((job?.mandatorySkills || []).map((s) => s.toLowerCase()));

    for (const c of completed) {
      for (const s of c.skills) skillCounts.set(s.name, (skillCounts.get(s.name) ?? 0) + 1);
      for (const m of c.score.missingMandatory) {
        const prev = missingCounts.get(m) ?? { count: 0, priority: 'Mandatory' };
        prev.count += 1;
        missingCounts.set(m, prev);
      }
      for (const p of c.score.missingPreferred) {
        const prev = missingCounts.get(p) ?? { count: 0, priority: 'Preferred' };
        prev.count += 1;
        missingCounts.set(p, prev);
      }
      if (c.totalExperienceYears < 2) expBuckets.set('0–1 yrs', (expBuckets.get('0–1 yrs') ?? 0) + 1);
      else if (c.totalExperienceYears < 4) expBuckets.set('2–3 yrs', (expBuckets.get('2–3 yrs') ?? 0) + 1);
      else if (c.totalExperienceYears < 7) expBuckets.set('4–6 yrs', (expBuckets.get('4–6 yrs') ?? 0) + 1);
      else expBuckets.set('7+ yrs', (expBuckets.get('7+ yrs') ?? 0) + 1);

      eduCounts.set(c.educationLabel, (eduCounts.get(c.educationLabel) ?? 0) + 1);
    }

    const report: ScreeningReportAnalytics = {
      sessionId: session.id,
      jobTitle: session.jobTitle,
      totalCandidates: all.length,
      processedCount: completed.length,
      shortlistedCount: all.filter((c) => c.reviewStatus === 'shortlisted').length,
      reviewRequiredCount: all.filter((c) => c.reviewStatus === 'review_required').length,
      failedCount: all.filter((c) => c.processingStatus === 'failed').length,
      duplicateCount: all.filter((c) => c.processingStatus === 'duplicate').length,
      avgScore: completed.length
        ? Math.round(completed.reduce((s, c) => s + c.score.overall, 0) / completed.length)
        : 0,
      scoreDistribution: bins.map(({ range, count }) => ({ range, count })),
      skillDistribution: Array.from(skillCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([skill, count]) => ({ skill, count, isMandatory: mandSet.has(skill.toLowerCase()) })),
      missingSkillsAnalysis: Array.from(missingCounts.entries())
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 10)
        .map(([skill, info]) => ({ skill, missingCount: info.count, priority: info.priority })),
      experienceDistribution: Array.from(expBuckets.entries()).map(([bucket, count]) => ({ bucket, count })),
      educationDistribution: Array.from(eduCounts.entries()).map(([label, count]) => ({ label, count })),
    };

    res.json(report);
  });

  // ML Performance Studio (K-Means, PCA 2D, Supervised Evaluations, Ranking Metrics)
  app.get('/api/screenings/:id/ml', requireAuth, (req, res) => {
    const session = store.data.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'Screening session not found.' });
    const cacheKey = `${session.id}:ml`;
    const cached = mlPayloadCache.get(cacheKey);
    if (cached) return res.json(cached);

    const list = store.data.candidates.filter((c) => c.sessionId === session.id);
    const payload = buildMLStudioPayload(list);
    mlPayloadCache.set(cacheKey, payload);
    res.json(payload);
  });

  // ================= CANDIDATES =================
  app.get('/api/candidates/:id', requireAuth, (req, res) => {
    const cand = store.data.candidates.find((c) => c.id === req.params.id);
    if (!cand) return res.status(404).json({ error: 'Candidate not found.' });
    const fairMode = String(req.query.fairMode || 'false') === 'true';

    rankCandidatesForSession(cand.sessionId);
    const sessionCandidates = store.data.candidates.filter((c) => c.sessionId === cand.sessionId);
    const job = store.data.jobs.find((j) => j.id === cand.jobId);
    const similar = findSimilarCandidatesKNN(cand.id, sessionCandidates, 4).map((item, idx) => ({
      similarity: item.similarity,
      candidate: fairMode ? maskCandidateForFairScreening(item.candidate, item.candidate.rank ?? idx + 1) : item.candidate,
    }));

    res.json({
      candidate: fairMode ? maskCandidateForFairScreening(cand, cand.rank ?? 1) : cand,
      job,
      similarCandidates: similar,
    });
  });

  app.get('/api/candidates/:id/evidence', requireAuth, (req, res) => {
    const cand = store.data.candidates.find((c) => c.id === req.params.id);
    if (!cand) return res.status(404).json({ error: 'Candidate not found.' });
    res.json({ evidence: cand.evidence, inferredMatches: cand.score.inferredMatches });
  });

  app.post('/api/candidates/:id/shortlist', requireAuth, (req: AuthedRequest, res) => {
    const cand = store.data.candidates.find((c) => c.id === req.params.id);
    if (!cand) return res.status(404).json({ error: 'Candidate not found.' });

    const schema = z.object({
      reviewStatus: z.enum(['unreviewed', 'shortlisted', 'review_required', 'reviewed', 'saved']),
      recruiterNotes: z.string().max(2000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid review status payload.' });

    cand.reviewStatus = parsed.data.reviewStatus;
    if (parsed.data.recruiterNotes !== undefined) {
      cand.recruiterNotes = parsed.data.recruiterNotes;
    }

    store.addAudit({
      actor: req.user!.name,
      action: `Marked Candidate ${parsed.data.reviewStatus.replace('_', ' ')}`,
      targetType: 'candidate',
      targetId: cand.id,
      details: `Updated status for ${cand.name} (${cand.resumeFileName}).`,
    });
    store.persist();
    res.json({ candidate: cand });
  });

  app.post('/api/candidates/:id/feedback', requireAuth, (req: AuthedRequest, res) => {
    const cand = store.data.candidates.find((c) => c.id === req.params.id);
    if (!cand) return res.status(404).json({ error: 'Candidate not found.' });

    const schema = z.object({
      label: z.enum(['relevant', 'maybe', 'not_relevant']),
      reason: z.string().min(2).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please select a label and provide a brief reason.' });

    const fb = {
      id: generateId('fb'),
      candidateId: cand.id,
      authorName: req.user!.name,
      label: parsed.data.label,
      reason: parsed.data.reason.trim(),
      createdAt: new Date().toISOString(),
    };
    cand.feedback.unshift(fb);
    mlPayloadCache.invalidateByPrefix(cand.sessionId);

    store.addAudit({
      actor: req.user!.name,
      action: 'Submitted Model Feedback',
      targetType: 'candidate',
      targetId: cand.id,
      details: `Labeled ${cand.name} as "${fb.label}" (stored for evaluation; does not auto-retrain production).`,
    });
    store.persist();
    res.status(201).json({ feedback: fb, candidate: cand });
  });

  // ================= DSA INSPECTOR ENDPOINTS =================
  app.get('/api/skills/suggest', requireAuth, (req, res) => {
    const prefix = String(req.query.q || '').trim();
    const suggestions = skillTrie.searchPrefix(prefix, 10);
    res.json({ prefix, suggestions });
  });

  app.get('/api/skills/graph', requireAuth, (req, res) => {
    const skill = String(req.query.skill || 'AWS').trim();
    const related = skillGraph.findRelated(skill, 2, 0.45);
    res.json({ skill, related });
  });

  // ================= AUDIT LOGS =================
  app.get('/api/audit', requireAuth, (_req, res) => {
    res.json({ logs: store.data.auditLogs.slice(0, 150) });
  });

  // Mount Vite middleware in dev, static dist in production
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TalentLens AI server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
