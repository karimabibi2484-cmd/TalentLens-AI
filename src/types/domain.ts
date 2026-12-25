export type UserRole = 'admin' | 'recruiter' | 'viewer';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organization: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface ScoreWeights {
  mandatorySkills: number;
  preferredSkills: number;
  semanticSimilarity: number;
  experience: number;
  education: number;
  projectsAndCerts: number;
}

export const DEFAULT_SCORE_WEIGHTS: ScoreWeights = {
  mandatorySkills: 35,
  preferredSkills: 15,
  semanticSimilarity: 20,
  experience: 15,
  education: 5,
  projectsAndCerts: 10,
};

export interface JobDescription {
  id: string;
  ownerId: string;
  title: string;
  company: string;
  category: string;
  rawText: string;
  minExperienceYears: number;
  requiredEducation: string;
  mandatorySkills: string[];
  preferredSkills: string[];
  certifications: string[];
  responsibilities: string[];
  technicalCompetencies: string[];
  softSkills: string[];
  weights: ScoreWeights;
  createdAt: string;
  updatedAt: string;
}

export type ProcessingFileStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'duplicate';

export type ReviewStatus =
  | 'unreviewed'
  | 'shortlisted'
  | 'review_required'
  | 'reviewed'
  | 'saved';

export interface ExtractedSkill {
  name: string;
  category: string;
  matchType: 'explicit' | 'inferred';
  confidence: number;
  evidence: string;
  section: string;
  viaSynonym?: string;
}

export interface CandidateExperience {
  role: string;
  company: string;
  duration: string;
  summary: string;
}

export interface CandidateEducation {
  degree: string;
  level: number;
  institution: string;
  year: string;
}

export interface CandidateProject {
  title: string;
  description: string;
  technologies: string[];
}

export interface EvidenceItem {
  skill: string;
  category: string;
  matchType: 'explicit' | 'inferred';
  evidence: string;
  section: string;
  confidence: number;
  relatedTo?: string;
}

export interface ScoreBreakdown {
  overall: number;
  mandatorySkills: number;
  preferredSkills: number;
  semanticSimilarity: number;
  experience: number;
  education: number;
  projectsAndCerts: number;
  mandatoryMetCount: number;
  mandatoryTotalCount: number;
  missingMandatory: string[];
  missingPreferred: string[];
  matchedMandatory: string[];
  matchedPreferred: string[];
  inferredMatches: Array<{ required: string; candidateSkill: string; distance: number; weight: number }>;
  explanation: string[];
  hasMandatoryGap: boolean;
}

export interface RecruiterFeedback {
  id: string;
  candidateId: string;
  authorName: string;
  label: 'relevant' | 'maybe' | 'not_relevant';
  reason: string;
  createdAt: string;
}

export interface CandidateRecord {
  id: string;
  sessionId: string;
  jobId: string;
  resumeFileName: string;
  fileType: string;
  fileHash: string;
  processingStatus: ProcessingFileStatus;
  errorMessage?: string;
  isDuplicate?: boolean;
  duplicateOfId?: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  totalExperienceYears: number;
  educationLevel: number;
  educationLabel: string;
  skills: ExtractedSkill[];
  certifications: string[];
  experience: CandidateExperience[];
  education: CandidateEducation[];
  projects: CandidateProject[];
  achievements: string[];
  extractionConfidence: number;
  qualityAlerts: string[];
  evidence: EvidenceItem[];
  score: ScoreBreakdown;
  rawTextSnippet: string;
  reviewStatus: ReviewStatus;
  recruiterNotes: string;
  clusterLabel?: string;
  pcaX?: number;
  pcaY?: number;
  rank?: number;
  feedback: RecruiterFeedback[];
  isDemoData?: boolean;
  processedAt: string;
}

export interface ScreeningSession {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  ownerId: string;
  name: string;
  status: 'idle' | 'processing' | 'completed' | 'completed_with_errors';
  isDemo: boolean;
  maxCapacity: number;
  totalUploaded: number;
  queued: number;
  processing: number;
  completed: number;
  failed: number;
  duplicateCount: number;
  avgProcessingMs: number;
  startedAt: string;
  completedAt?: string;
  weightsSnapshot: ScoreWeights;
  modelVersion: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  targetType: 'job' | 'screening' | 'candidate' | 'weights' | 'auth' | 'export';
  targetId: string;
  details: string;
}

export interface SmartSearchFilters {
  query: string;
  skills: string[];
  minExperience?: number;
  minScore?: number;
  educationLevel?: number;
  certifications: string[];
  status?: ReviewStatus;
  processingStatus?: ProcessingFileStatus;
  hasMandatoryGap?: boolean;
}

export interface ConfusionMatrix {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export interface ModelEvaluationResult {
  modelName: string;
  taskType: 'classification' | 'ensemble';
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  specificity: number;
  aucRoc: number;
  confusionMatrix: ConfusionMatrix;
  featureImportances?: Array<{ feature: string; importance: number }>;
  decisionRules?: string[];
  note: string;
}

export interface RankingMetrics {
  precisionAt5: number;
  recallAt5: number;
  ndcgAt5: number;
  precisionAt10: number;
  ndcgAt10: number;
}

export interface ClusterPoint {
  candidateId: string;
  name: string;
  clusterId: number;
  clusterLabel: string;
  x: number;
  y: number;
  score: number;
  topSkills: string[];
}

export interface DashboardAnalytics {
  totalSessions: number;
  totalResumesProcessed: number;
  totalShortlisted: number;
  avgProcessingTimeSec: number;
  activityTimeline: Array<{ label: string; processed: number; shortlisted: number }>;
  recentSessions: ScreeningSession[];
  savedJobs: JobDescription[];
  topCandidates: Array<CandidateRecord & { jobTitle: string }>;
  recentAudit: AuditLogEntry[];
}

export interface ScreeningReportAnalytics {
  sessionId: string;
  jobTitle: string;
  totalCandidates: number;
  processedCount: number;
  shortlistedCount: number;
  reviewRequiredCount: number;
  failedCount: number;
  duplicateCount: number;
  avgScore: number;
  scoreDistribution: Array<{ range: string; count: number }>;
  skillDistribution: Array<{ skill: string; count: number; isMandatory: boolean }>;
  missingSkillsAnalysis: Array<{ skill: string; missingCount: number; priority: 'Mandatory' | 'Preferred' }>;
  experienceDistribution: Array<{ bucket: string; count: number }>;
  educationDistribution: Array<{ label: string; count: number }>;
}

export interface MLStudioPayload {
  datasetInfo: {
    sourceLabel: string;
    totalSamples: number;
    trainSize: number;
    testSize: number;
    positiveLabelDefinition: string;
    recruiterFeedbackCount: number;
  };
  evaluations: ModelEvaluationResult[];
  rankingMetrics: RankingMetrics;
  clusters: ClusterPoint[];
  clusterSummaries: Array<{ id: number; label: string; count: number; topSkills: string[] }>;
  pcaVarianceExplained: { pc1: number; pc2: number };
}
