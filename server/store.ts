import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { analyzeJobDescription, extractResumeProfile, SparseTfidfVectorizer } from './engine/nlp';
import { scoreCandidateAgainstJob } from './engine/scoring';
import {
  DEFAULT_SCORE_WEIGHTS,
  type AuditLogEntry,
  type AuthUser,
  type CandidateRecord,
  type JobDescription,
  type ScreeningSession,
} from '../src/types/domain';

export interface StoredUser extends AuthUser {
  passwordHash: string;
  salt: string;
}

export interface PersistedDatabase {
  users: StoredUser[];
  jobs: JobDescription[];
  sessions: ScreeningSession[];
  candidates: CandidateRecord[];
  auditLogs: AuditLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'store.json');

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (computed.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(computed, storedBuf);
}

export function sha256(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function buildDemoResumeText(index: number, jobCategory: string): { fileName: string; text: string } {
  const firstNames = [
    'Aarav', 'Priya', 'Marcus', 'Elena', 'Noah', 'Sofia', 'Liam', 'Ananya',
    'Daniel', 'Mei', 'Lucas', 'Zara', 'Ethan', 'Maya', 'Victor', 'Hannah',
    'Rohan', 'Claire', 'Owen', 'Nadia', 'Samuel', 'Isabella', 'Arjun', 'Grace',
    'David', 'Aisha', 'Caleb', 'Tessa', 'Karan', 'Olivia', 'Mateo', 'Layla',
    'Nathan', 'Diya', 'Julian', 'Chloe',
  ];
  const lastNames = [
    'Patel', 'Sharma', 'Vance', 'Rostova', 'Bennett', 'Morales', 'Chen', 'Nair',
    'Brooks', 'Lin', 'Kowalski', 'Alvarez', 'Hughes', 'Reddy', 'Okafor', 'Kim',
    'Mehta', 'Dubois', 'Foster', 'Haddad', 'Park', 'Moretti', 'Iyer', 'Walsh',
    'Osei', 'Khan', 'Rivera', 'Sullivan', 'Verma', 'Novak', 'Cruz', 'Farooq',
  ];

  const first = firstNames[index % firstNames.length];
  const last = lastNames[(index * 7 + 3) % lastNames.length];
  const name = `${first} ${last}`;
  const email = `${first.toLowerCase()}.${last.toLowerCase()}.${index}@example.com`;
  const years = 1 + (index % 9);

  const degrees = [
    `Bachelor of Science in Computer Science — ${2015 + (index % 9)}`,
    `Master of Science in Data Science — ${2017 + (index % 7)}`,
    `B.Tech in Software Engineering — ${2014 + (index % 10)}`,
    `Master of Technology in Artificial Intelligence — ${2018 + (index % 6)}`,
  ];

  const profiles = jobCategory === 'Data Science & ML'
    ? [
        'Python, SQL, Machine Learning, Scikit-learn, Pandas, NumPy, PyTorch, Docker, AWS, FastAPI, Statistics, Feature Engineering',
        'Python, Postgres, ML, Deep Learning, TensorFlow, Airflow, ETL, GCP, Kubernetes, Data Visualization, NLP',
        'Python, SQL, Statistics, Pandas, Scikit-learn, Tableau, BigQuery, Collaboration, Problem Solving',
        'Java, Spring Boot, MySQL, REST API, Docker, Linux, Git, Agile',
        'Python, NLP, LLM, PyTorch, FastAPI, Redis, PostgreSQL, AWS, Docker, CI/CD, System Design',
      ]
    : [
        'TypeScript, React, Node.js, PostgreSQL, AWS, Docker, Kubernetes, REST API, GraphQL, CI/CD, Jest, System Design',
        'Python, FastAPI, Postgres, Redis, Docker, Terraform, AWS, Microservices, Pytest, Linux, Git',
        'JavaScript, React, Next.js, Tailwind CSS, Node.js, MongoDB, Cypress, Figma, Communication',
        'Java, Spring Boot, PostgreSQL, Kafka, Kubernetes, GCP, Jenkins, Unit Testing, Agile',
        'TypeScript, Vue.js, Node.js, MySQL, Azure, Docker, CI/CD, Leadership, REST API',
        'Go, Rust, PostgreSQL, Redis, gRPC, Kubernetes, Prometheus, Grafana, Distributed Systems',
      ];

  const chosenSkills = profiles[index % profiles.length];
  const certs =
    index % 3 === 0
      ? 'AWS Certified Solutions Architect\nCertified Kubernetes Administrator (CKA)'
      : index % 4 === 0
      ? 'Google Cloud Professional Cloud Architect'
      : index % 5 === 0
      ? 'HashiCorp Terraform Associate'
      : 'Scrum Master (CSM)';

  const text = `${name}
${email}
+1 (415) 555-${String(1000 + index * 13).slice(0, 4)}
Location: ${['San Francisco, CA', 'Austin, TX', 'Bengaluru, IN', 'London, UK', 'Toronto, CA', 'Berlin, DE'][index % 6]}

Summary
Engineer with ${years} years of experience building scalable production systems, data pipelines, and cloud-native applications. Focused on reliability, maintainability, and measurable business outcomes.

Skills
${chosenSkills}, Git, Problem Solving, Collaboration

Experience
Senior Software Engineer — Northstar Systems | 2022 - Present
Led backend architecture and API performance optimization using ${chosenSkills.split(',').slice(0, 4).join(', ')}. Reduced median query latency by 42% and mentored junior engineers.
Software Engineer — Harbor Cloud Technologies | 2019 - 2022
Designed and tested production services with ${chosenSkills.split(',').slice(3, 7).join(', ')}. Improved automated deployment reliability and test coverage to 91%.

Projects
Distributed Analytics Engine: Built an asynchronous ingestion pipeline processing 120k events per minute using ${chosenSkills.split(',').slice(0, 3).join(', ')}.
Automated Screening Utility: Implemented structured document indexing and search scoring with unit tests and CI/CD automation.

Education
${degrees[index % degrees.length]}

Certifications
${certs}

Achievements
Recognized with Engineering Excellence Award for cutting cloud infrastructure spend by 28% while maintaining 99.95% uptime.`;

  return {
    fileName: `${first}_${last}_Resume_${index + 1}.txt`,
    text,
  };
}

function createInitialSeed(): PersistedDatabase {
  const demoUserCreds = hashPassword(crypto.randomBytes(24).toString('hex'));
  const demoUser: StoredUser = {
    id: 'usr_demo_recruiter',
    name: 'Elena Carter',
    email: 'demo@talentlens.ai',
    role: 'recruiter',
    organization: 'TalentLens Demo Workspace',
    isDemo: true,
    passwordHash: demoUserCreds.hash,
    salt: demoUserCreds.salt,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 12).toISOString(),
  };

  const jd1Text = `Senior Full-Stack Platform Engineer — Meridian Cloud

About the role
We are hiring a Senior Full-Stack Platform Engineer to design scalable recruitment analytics APIs, real-time document pipelines, and accessible enterprise dashboards.

Responsibilities
- Architect high-throughput REST APIs and asynchronous background processing pipelines
- Design and maintain relational PostgreSQL schemas with strong indexing and query performance
- Build responsive, accessible React and TypeScript interfaces for enterprise users
- Collaborate with DevOps to deploy containerized workloads on AWS and Kubernetes

Requirements
- 4+ years of experience in production software engineering
- Strong proficiency in TypeScript, React, Node.js, PostgreSQL, AWS, and Docker
- Bachelor's degree in Computer Science or equivalent practical experience
- Experience with REST API design and automated unit testing

Preferred
- Kubernetes, Redis, GraphQL, CI/CD, Terraform, System Design
- AWS Certified Solutions Architect certification
- Strong communication, leadership, and mentoring skills`;

  const jd2Text = `Applied Machine Learning Engineer — Veridian Data Labs

Responsibilities
- Build NLP extraction and candidate relevance ranking pipelines using Python and Scikit-learn
- Evaluate classification and ranking models using Precision@K, NDCG, and F1 metrics
- Productionize ML workflows with FastAPI, Docker, and cloud infrastructure

Requirements
- 3+ years of experience in Machine Learning, Python, SQL, and Scikit-learn
- Experience with NLP, Pandas, NumPy, and Statistics
- Master's or Bachelor's degree in Computer Science, Data Science, or quantitative field

Preferred
- PyTorch, TensorFlow, Deep Learning, AWS, FastAPI, Docker, LLM, ETL`;

  const analysis1 = analyzeJobDescription(jd1Text);
  const analysis2 = analyzeJobDescription(jd2Text);

  const job1: JobDescription = {
    id: 'job_demo_fullstack',
    ownerId: demoUser.id,
    title: 'Senior Full-Stack Platform Engineer',
    company: 'Meridian Cloud',
    category: 'Software Engineering',
    rawText: jd1Text,
    minExperienceYears: 4,
    requiredEducation: "Bachelor's Degree",
    mandatorySkills: analysis1.mandatorySkills.length
      ? analysis1.mandatorySkills
      : ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'AWS', 'Docker'],
    preferredSkills: analysis1.preferredSkills.length
      ? analysis1.preferredSkills
      : ['Kubernetes', 'Redis', 'GraphQL', 'CI/CD', 'Terraform'],
    certifications: analysis1.certifications,
    responsibilities: analysis1.responsibilities,
    technicalCompetencies: analysis1.technicalCompetencies,
    softSkills: analysis1.softSkills,
    weights: { ...DEFAULT_SCORE_WEIGHTS },
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 6).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
  };

  const job2: JobDescription = {
    id: 'job_demo_ml',
    ownerId: demoUser.id,
    title: 'Applied Machine Learning Engineer',
    company: 'Veridian Data Labs',
    category: 'Data Science & ML',
    rawText: jd2Text,
    minExperienceYears: 3,
    requiredEducation: "Bachelor's Degree",
    mandatorySkills: ['Python', 'SQL', 'Machine Learning', 'Scikit-learn', 'NLP', 'Pandas'],
    preferredSkills: ['PyTorch', 'FastAPI', 'Docker', 'AWS', 'LLM', 'Statistics'],
    certifications: [],
    responsibilities: analysis2.responsibilities,
    technicalCompetencies: analysis2.technicalCompetencies,
    softSkills: analysis2.softSkills,
    weights: { ...DEFAULT_SCORE_WEIGHTS },
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
  };

  const session1: ScreeningSession = {
    id: 'scr_demo_q4',
    jobId: job1.id,
    jobTitle: job1.title,
    company: job1.company,
    ownerId: demoUser.id,
    name: 'Q4 Platform Hiring Batch (Demo)',
    status: 'completed_with_errors',
    isDemo: true,
    maxCapacity: 1500,
    totalUploaded: 28,
    queued: 0,
    processing: 0,
    completed: 25,
    failed: 1,
    duplicateCount: 2,
    avgProcessingMs: 42,
    startedAt: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(),
    completedAt: new Date(Date.now() - 1000 * 60 * 60 * 29.8).toISOString(),
    weightsSnapshot: { ...DEFAULT_SCORE_WEIGHTS },
    modelVersion: 'nlp-tfidf-v1.0',
  };

  const rawResumes = Array.from({ length: 25 }, (_, i) => buildDemoResumeText(i, job1.category));
  const vectorizer = new SparseTfidfVectorizer(1200);
  vectorizer.fit([job1.rawText, ...rawResumes.map((r) => r.text)]);
  const jobVec = vectorizer.transform(job1.rawText);

  const candidates: CandidateRecord[] = rawResumes.map((item, idx) => {
    const parsed = extractResumeProfile(item.text, item.fileName);
    const score = scoreCandidateAgainstJob(parsed, job1, jobVec, vectorizer);
    const reviewStatus =
      idx === 0 || idx === 6 || idx === 12
        ? 'shortlisted'
        : idx === 3 || idx === 10
        ? 'review_required'
        : idx === 1
        ? 'reviewed'
        : 'unreviewed';

    return {
      id: `cand_demo_${idx + 1}`,
      sessionId: session1.id,
      jobId: job1.id,
      resumeFileName: item.fileName,
      fileType: idx % 2 === 0 ? 'pdf' : 'docx',
      fileHash: sha256(item.text),
      processingStatus: 'completed',
      ...parsed,
      score,
      reviewStatus,
      recruiterNotes:
        idx === 0
          ? 'Strong end-to-end distributed systems background and explicit match on all core stack requirements.'
          : idx === 3
          ? 'Missing explicit mandatory skill; worth evaluating transferable experience during panel review.'
          : '',
      feedback:
        idx === 0
          ? [
              {
                id: 'fb_seed_1',
                candidateId: 'cand_demo_1',
                authorName: 'Elena Carter',
                label: 'relevant',
                reason: 'Exact architecture match and measurable latency impact.',
                createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
              },
            ]
          : idx === 3
          ? [
              {
                id: 'fb_seed_2',
                candidateId: 'cand_demo_4',
                authorName: 'Elena Carter',
                label: 'not_relevant',
                reason: 'Lacks required TypeScript/React frontend delivery experience.',
                createdAt: new Date(Date.now() - 1000 * 60 * 60 * 11).toISOString(),
              },
            ]
          : [],
      isDemoData: true,
      processedAt: new Date(Date.now() - 1000 * 60 * 60 * (29 - (idx % 5))).toISOString(),
    };
  });

  // Add 1 realistic extraction failure record (isolated so batch completed)
  candidates.push({
    id: 'cand_demo_failed_1',
    sessionId: session1.id,
    jobId: job1.id,
    resumeFileName: 'Scanned_Image_CV_Legacy.pdf',
    fileType: 'pdf',
    fileHash: sha256('scanned_legacy_placeholder'),
    processingStatus: 'failed',
    errorMessage: 'No text extracted from PDF (file appears to be scanned image-only; OCR required).',
    name: 'Scanned Image CV Legacy',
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
    qualityAlerts: ['Unreadable scanned document — manual review or OCR upload required.'],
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
      mandatoryTotalCount: job1.mandatorySkills.length,
      missingMandatory: job1.mandatorySkills,
      missingPreferred: job1.preferredSkills,
      matchedMandatory: [],
      matchedPreferred: [],
      inferredMatches: [],
      explanation: ['Extraction failed before scoring could run.'],
      hasMandatoryGap: true,
    },
    rawTextSnippet: '',
    reviewStatus: 'review_required',
    recruiterNotes: '',
    feedback: [],
    isDemoData: true,
    processedAt: new Date(Date.now() - 1000 * 60 * 60 * 29.5).toISOString(),
  });

  // Add 2 duplicate records detected by SHA-256 fingerprint
  for (let d = 0; d < 2; d += 1) {
    candidates.push({
      ...candidates[d],
      id: `cand_demo_dup_${d + 1}`,
      resumeFileName: `Duplicate_Copy_${candidates[d].resumeFileName}`,
      processingStatus: 'duplicate',
      isDuplicate: true,
      duplicateOfId: candidates[d].id,
      reviewStatus: 'unreviewed',
      recruiterNotes: '',
      feedback: [],
      errorMessage: `Identical SHA-256 content fingerprint matched ${candidates[d].resumeFileName}.`,
    });
  }

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'aud_seed_1',
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(),
      actor: 'Elena Carter',
      action: 'Created Screening Session',
      targetType: 'screening',
      targetId: session1.id,
      details: 'Initialized Q4 Platform Hiring Batch (Demo) with capacity 1,500 resumes and NLP-TFIDF v1.0 baseline.',
    },
    {
      id: 'aud_seed_2',
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 29.8).toISOString(),
      actor: 'System Worker Queue',
      action: 'Completed Batch Processing',
      targetType: 'screening',
      targetId: session1.id,
      details: 'Processed 25 resumes, flagged 2 SHA-256 duplicates, isolated 1 unreadable PDF error.',
    },
    {
      id: 'aud_seed_3',
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
      actor: 'Elena Carter',
      action: 'Shortlisted Candidate',
      targetType: 'candidate',
      targetId: 'cand_demo_1',
      details: 'Marked Aarav Patel as shortlisted for human engineering panel evaluation.',
    },
  ];

  return {
    users: [demoUser],
    jobs: [job1, job2],
    sessions: [session1],
    candidates,
    auditLogs,
  };
}

class DataStore {
  data: PersistedDatabase;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.data = this.load();
  }

  private load(): PersistedDatabase {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as PersistedDatabase;
        if (Array.isArray(parsed.users) && Array.isArray(parsed.jobs) && Array.isArray(parsed.sessions)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
    const seed = createInitialSeed();
    this.writeSync(seed);
    return seed;
  }

  private writeSync(db: PersistedDatabase): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE);
  }

  persist(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      try {
        this.writeSync(this.data);
      } catch (err) {
        console.error('Failed to persist store:', err);
      }
    }, 150);
  }

  persistNow(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.writeSync(this.data);
  }

  addAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): void {
    this.data.auditLogs.unshift({
      id: generateId('aud'),
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs.length = 500;
    }
    this.persist();
  }
}

export const store = new DataStore();
