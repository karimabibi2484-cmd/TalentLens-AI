import type {
  AuthUser,
  CandidateRecord,
  DashboardAnalytics,
  JobDescription,
  MLStudioPayload,
  ReviewStatus,
  ScoreWeights,
  ScreeningReportAnalytics,
  ScreeningSession,
  SmartSearchFilters,
  AuditLogEntry,
} from '../types/domain';

let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // Keep default message
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  loginDemo: () => request<{ token: string; user: AuthUser }>('/api/auth/demo', { method: 'POST' }),
  login: (email: string, password: string) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: { name: string; email: string; password: string; organization?: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => request<{ user: AuthUser }>('/api/auth/me'),

  // Dashboard
  getDashboard: () => request<DashboardAnalytics>('/api/analytics/dashboard'),

  // Jobs
  getJobs: () => request<{ jobs: JobDescription[] }>('/api/jobs'),
  analyzeJob: (rawText: string) =>
    request<{
      mandatorySkills: string[];
      preferredSkills: string[];
      certifications: string[];
      minExperienceYears: number;
      requiredEducation: string;
      responsibilities: string[];
      technicalCompetencies: string[];
      softSkills: string[];
    }>('/api/jobs/analyze', {
      method: 'POST',
      body: JSON.stringify({ rawText }),
    }),
  createJob: (payload: Partial<JobDescription>) =>
    request<{ job: JobDescription }>('/api/jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateJob: (id: string, payload: Partial<JobDescription>) =>
    request<{ job: JobDescription }>(`/api/jobs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteJob: (id: string) => request<{ deleted: boolean }>(`/api/jobs/${id}`, { method: 'DELETE' }),

  // Screenings
  getScreenings: () => request<{ sessions: ScreeningSession[] }>('/api/screenings'),
  createScreening: (jobId: string, name: string) =>
    request<{ session: ScreeningSession }>('/api/screenings', {
      method: 'POST',
      body: JSON.stringify({ jobId, name }),
    }),
  deleteScreening: (id: string) =>
    request<{ deleted: boolean }>(`/api/screenings/${id}`, { method: 'DELETE' }),
  updateWeights: (id: string, weights: ScoreWeights) =>
    request<{ session: ScreeningSession; weights: ScoreWeights; rescoredCount: number }>(
      `/api/screenings/${id}/weights`,
      { method: 'POST', body: JSON.stringify(weights) }
    ),
  uploadChunk: (id: string, files: File[], signal?: AbortSignal) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return request<{
      session: ScreeningSession;
      accepted: Array<{ id: string; fileName: string; status: string }>;
      duplicates: Array<{ fileName: string; reason: string }>;
    }>(`/api/screenings/${id}/upload`, {
      method: 'POST',
      body: fd,
      signal,
    });
  },
  enqueueDemoBatch: (id: string, count: number) =>
    request<{ session: ScreeningSession; enqueued: number }>(`/api/screenings/${id}/demo-batch`, {
      method: 'POST',
      body: JSON.stringify({ count }),
    }),
  getScreeningStatus: (id: string) =>
    request<{
      session: ScreeningSession;
      remaining: number;
      progressPct: number;
      estimatedSecondsRemaining: number | null;
      failedFiles: Array<{ id: string; fileName: string; errorMessage: string }>;
      queuePending: number;
      queueRunning: number;
    }>(`/api/screenings/${id}/status`),
  getResults: (id: string, params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return request<{
      session: ScreeningSession;
      job: JobDescription;
      candidates: CandidateRecord[];
      pagination: { page: number; pageSize: number; total: number; totalPages: number };
      appliedSmartFilters: SmartSearchFilters | null;
    }>(`/api/screenings/${id}/results?${qs.toString()}`);
  },
  compareCandidates: (id: string, ids: string[], fairMode: boolean) =>
    request<{ job: JobDescription; candidates: CandidateRecord[] }>(
      `/api/screenings/${id}/compare?ids=${encodeURIComponent(ids.join(','))}&fairMode=${fairMode}`
    ),
  getReports: (id: string) => request<ScreeningReportAnalytics>(`/api/screenings/${id}/reports`),
  getMLStudio: (id: string) => request<MLStudioPayload>(`/api/screenings/${id}/ml`),
  downloadExport: async (id: string, format: 'csv' | 'xlsx', fairMode: boolean) => {
    const headers = new Headers();
    if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
    const res = await fetch(`/api/screenings/${id}/export?format=${format}&fairMode=${fairMode}`, { headers });
    if (!res.ok) throw new Error('Export failed.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `talentlens-${id}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Candidates
  getCandidate: (id: string, fairMode: boolean) =>
    request<{
      candidate: CandidateRecord;
      job: JobDescription;
      similarCandidates: Array<{ similarity: number; candidate: CandidateRecord }>;
    }>(`/api/candidates/${id}?fairMode=${fairMode}`),
  updateShortlist: (id: string, reviewStatus: ReviewStatus, recruiterNotes?: string) =>
    request<{ candidate: CandidateRecord }>(`/api/candidates/${id}/shortlist`, {
      method: 'POST',
      body: JSON.stringify({ reviewStatus, recruiterNotes }),
    }),
  submitFeedback: (id: string, label: 'relevant' | 'maybe' | 'not_relevant', reason: string) =>
    request<{ candidate: CandidateRecord }>(`/api/candidates/${id}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ label, reason }),
    }),

  // DSA Explorers & Audit
  suggestSkills: (q: string) =>
    request<{ prefix: string; suggestions: string[] }>(`/api/skills/suggest?q=${encodeURIComponent(q)}`),
  getSkillGraph: (skill: string) =>
    request<{ skill: string; related: Array<{ skill: string; weight: number; distance: number }> }>(
      `/api/skills/graph?skill=${encodeURIComponent(skill)}`
    ),
  getAuditLogs: () => request<{ logs: AuditLogEntry[] }>('/api/audit'),
};
