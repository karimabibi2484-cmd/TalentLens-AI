import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  GitCompare,
  HelpCircle,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  CandidateRecord,
  JobDescription,
  ReviewStatus,
  ScoreWeights,
  ScreeningSession,
  SmartSearchFilters,
} from '../types/domain';

interface CandidatesViewProps {
  sessionId: string | null;
  fairMode: boolean;
  onOpenCandidate: (id: string) => void;
  onCompareSelected: (ids: string[]) => void;
  onGoToUpload: () => void;
}

const DEFAULT_COLUMNS = {
  skills: true,
  experience: true,
  education: true,
  projects: true,
  missing: true,
  status: true,
  review: true,
};

const REVIEW_LABELS: Record<ReviewStatus, string> = {
  unreviewed: 'Unreviewed',
  shortlisted: 'Shortlisted',
  review_required: 'Manual review',
  reviewed: 'Reviewed',
  saved: 'Saved',
};

export function CandidatesView({
  sessionId,
  fairMode,
  onOpenCandidate,
  onCompareSelected,
  onGoToUpload,
}: CandidatesViewProps) {
  const [session, setSession] = useState<ScreeningSession | null>(null);
  const [job, setJob] = useState<JobDescription | null>(null);
  const [candidates, setCandidates] = useState<CandidateRecord[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 15, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters & sorting
  const [smartInput, setSmartInput] = useState('');
  const [activeSmartQuery, setActiveSmartQuery] = useState('');
  const [appliedSmartFilters, setAppliedSmartFilters] = useState<SmartSearchFilters | null>(null);
  const [search, setSearch] = useState('');
  const [minScore, setMinScore] = useState('');
  const [minExperience, setMinExperience] = useState('');
  const [reviewStatus, setReviewStatus] = useState('');
  const [processingStatus, setProcessingStatus] = useState('completed');
  const [skillFilter, setSkillFilter] = useState('');
  const [mandatoryGap, setMandatoryGap] = useState('');
  const [sortBy, setSortBy] = useState('rank');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  // Column visibility, selection, Explain My Rank modal, Weight drawer
  const [columns, setColumns] = useState(DEFAULT_COLUMNS);
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [explainCandidate, setExplainCandidate] = useState<CandidateRecord | null>(null);
  const [showWeights, setShowWeights] = useState(false);
  const [weightsDraft, setWeightsDraft] = useState<ScoreWeights | null>(null);
  const [savingWeights, setSavingWeights] = useState(false);

  const loadResults = async () => {
    if (!sessionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getResults(sessionId, {
        page,
        pageSize: 15,
        sortBy,
        sortDir,
        fairMode,
        search,
        smartQuery: activeSmartQuery,
        minScore,
        minExperience,
        reviewStatus,
        processingStatus,
        skill: skillFilter,
        mandatoryGap,
      });
      setSession(res.session);
      setJob(res.job);
      setCandidates(res.candidates);
      setPagination(res.pagination);
      setAppliedSmartFilters(res.appliedSmartFilters);
      if (res.job && !weightsDraft) {
        setWeightsDraft({ ...res.job.weights });
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load candidates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      void loadResults();
    }, 150);
    return () => clearTimeout(t);
  }, [
    sessionId,
    page,
    sortBy,
    sortDir,
    fairMode,
    search,
    activeSmartQuery,
    minScore,
    minExperience,
    reviewStatus,
    processingStatus,
    skillFilter,
    mandatoryGap,
  ]);

  const handleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'rank' || col === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  };

  const handleQuickShortlist = async (c: CandidateRecord, nextStatus: ReviewStatus) => {
    try {
      await api.updateShortlist(c.id, nextStatus);
      setCandidates((prev) =>
        prev.map((item) => (item.id === c.id ? { ...item, reviewStatus: nextStatus } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleSaveWeights = async () => {
    if (!sessionId || !weightsDraft) return;
    setSavingWeights(true);
    try {
      await api.updateWeights(sessionId, weightsDraft);
      setShowWeights(false);
      await loadResults();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update weights.');
    } finally {
      setSavingWeights(false);
    }
  };

  if (!sessionId) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-base font-semibold text-slate-900 dark:text-white">No screening session selected</p>
        <p className="mt-1 text-sm text-slate-500">Upload a resume batch to rank and evaluate candidates.</p>
        <button
          type="button"
          onClick={onGoToUpload}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Start Screening
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Candidate Rankings
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {session ? `${session.name} · ${pagination.total} matching records` : 'Loading batch...'}
            {job ? ` · ${job.mandatorySkills.length} mandatory requirements` : ''}
            {fairMode ? ' · Fair Screening Active (identities masked)' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => onCompareSelected(selectedIds)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white whitespace-nowrap hover:bg-blue-700"
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span>Compare ({selectedIds.length}/5)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowWeights((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Weights</span>
          </button>
          <button
            type="button"
            onClick={() => void api.downloadExport(sessionId, 'csv', fairMode)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void api.downloadExport(sessionId, 'xlsx', fairMode)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {/* Live Weight Adjustment Panel */}
      {showWeights && weightsDraft && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recruiter-Controlled Scoring Weights
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Updating weights re-scores all candidates immediately and records an audit log entry.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWeights(false)}
              aria-label="Close weights panel"
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {(
              [
                ['mandatorySkills', 'Mandatory'],
                ['preferredSkills', 'Preferred'],
                ['semanticSimilarity', 'TF-IDF Sim'],
                ['experience', 'Experience'],
                ['education', 'Education'],
                ['projectsAndCerts', 'Projects/Certs'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="block text-xs">
                <div className="mb-1 flex justify-between text-slate-700 dark:text-slate-300">
                  <span>{label}</span>
                  <span className="font-mono tabular-nums">{weightsDraft[k]}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={weightsDraft[k]}
                  onChange={(e) => setWeightsDraft((w) => (w ? { ...w, [k]: Number(e.target.value) } : w))}
                  className="w-full accent-blue-600"
                />
              </label>
            ))}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={handleSaveWeights}
              disabled={savingWeights}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {savingWeights ? 'Re-scoring...' : 'Apply & Re-rank'}
            </button>
          </div>
        </div>
      )}

      {/* Smart Natural-Language Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setActiveSmartQuery(smartInput);
          setPage(1);
        }}
        className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            aria-label="Smart natural language search"
            value={smartInput}
            onChange={(e) => setSmartInput(e.target.value)}
            placeholder='Try Smart Search: "Python, SQL, cloud experience and at least 3 years"'
            className="w-full rounded-lg border border-transparent bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white whitespace-nowrap hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            Smart Filter
          </button>
          {activeSmartQuery && (
            <button
              type="button"
              onClick={() => {
                setSmartInput('');
                setActiveSmartQuery('');
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Clear
            </button>
          )}
        </div>
      </form>

      {appliedSmartFilters && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-medium text-slate-800 dark:text-slate-200">Parsed filters:</span>
          {appliedSmartFilters.skills.length > 0 && (
            <span>Skills: {appliedSmartFilters.skills.join(', ')}</span>
          )}
          {appliedSmartFilters.minExperience !== undefined && (
            <span>· Min {appliedSmartFilters.minExperience} yrs exp</span>
          )}
          {appliedSmartFilters.minScore !== undefined && (
            <span>· Score ≥ {appliedSmartFilters.minScore}%</span>
          )}
          {appliedSmartFilters.educationLevel !== undefined && (
            <span>· Education level ≥ {appliedSmartFilters.educationLevel}</span>
          )}
          {appliedSmartFilters.status && <span>· Status: {REVIEW_LABELS[appliedSmartFilters.status]}</span>}
        </div>
      )}

      {/* Structured Filters Row */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          aria-label="Filter by candidate or keyword"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search name or skill..."
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900"
        />
        <input
          type="text"
          aria-label="Filter by specific skill"
          value={skillFilter}
          onChange={(e) => {
            setSkillFilter(e.target.value);
            setPage(1);
          }}
          placeholder="Skill (e.g. AWS)"
          className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900"
        />
        <input
          type="number"
          min={0}
          max={100}
          aria-label="Minimum matching score"
          value={minScore}
          onChange={(e) => {
            setMinScore(e.target.value);
            setPage(1);
          }}
          placeholder="Min score %"
          className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs tabular-nums outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900"
        />
        <input
          type="number"
          min={0}
          max={30}
          aria-label="Minimum years of experience"
          value={minExperience}
          onChange={(e) => {
            setMinExperience(e.target.value);
            setPage(1);
          }}
          placeholder="Min yrs"
          className="w-28 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs tabular-nums outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900"
        />
        <select
          aria-label="Filter by review status"
          value={reviewStatus}
          onChange={(e) => {
            setReviewStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="">All review states</option>
          <option value="shortlisted">Shortlisted</option>
          <option value="review_required">Manual review</option>
          <option value="reviewed">Reviewed</option>
          <option value="saved">Saved</option>
          <option value="unreviewed">Unreviewed</option>
        </select>
        <select
          aria-label="Filter by processing status"
          value={processingStatus}
          onChange={(e) => {
            setProcessingStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="completed">Processed</option>
          <option value="">All files</option>
          <option value="failed">Failed</option>
          <option value="duplicate">Duplicates</option>
          <option value="queued">Queued</option>
        </select>
        <select
          aria-label="Filter by mandatory requirement status"
          value={mandatoryGap}
          onChange={(e) => {
            setMandatoryGap(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="">Mandatory: Any</option>
          <option value="false">All mandatory met</option>
          <option value="true">Has mandatory gaps</option>
        </select>

        <div className="relative ml-auto">
          <button
            type="button"
            onClick={() => setShowColumnsMenu((v) => !v)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            Columns
          </button>
          {showColumnsMenu && (
            <div className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              {Object.entries(columns).map(([key, val]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs capitalize hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={() => setColumns((prev) => ({ ...prev, [key]: !prev[key as keyof typeof prev] }))}
                  />
                  <span>{key}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Server-Side Paginated Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="w-9 px-3 py-3">
                  <span className="sr-only">Compare</span>
                </th>
                <th className="px-3 py-3 font-medium">
                  <button type="button" onClick={() => handleSort('rank')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Rank <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-medium">
                  <button type="button" onClick={() => handleSort('name')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Candidate <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button type="button" onClick={() => handleSort('score')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Score <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                {columns.skills && (
                  <th className="px-3 py-3 text-right font-medium">
                    <button type="button" onClick={() => handleSort('skills')} className="inline-flex items-center gap-1 hover:text-slate-900">
                      Mandatory <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                )}
                {columns.experience && (
                  <th className="px-3 py-3 text-right font-medium">
                    <button type="button" onClick={() => handleSort('experience')} className="inline-flex items-center gap-1 hover:text-slate-900">
                      Exp <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                )}
                {columns.education && <th className="px-3 py-3 font-medium">Education</th>}
                {columns.projects && <th className="px-3 py-3 text-right font-medium">Projects</th>}
                {columns.missing && <th className="px-3 py-3 font-medium">Missing Mandatory</th>}
                {columns.status && <th className="px-3 py-3 font-medium">File Status</th>}
                {columns.review && <th className="px-3 py-3 font-medium">Review</th>}
                <th className="px-3 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={12} className="px-4 py-3">
                      <div className="h-5 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : candidates.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-sm text-slate-500">
                    No candidates match your current filters.
                  </td>
                </tr>
              ) : (
                candidates.map((c) => {
                  const selected = selectedIds.includes(c.id);
                  return (
                    <tr
                      key={c.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={!selected && selectedIds.length >= 5}
                          onChange={() => toggleSelect(c.id)}
                          aria-label={`Select ${c.name} for comparison`}
                        />
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                        {c.rank ?? '—'}
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenCandidate(c.id)}
                          className="text-left font-semibold text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
                        >
                          {c.name}
                        </button>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {c.resumeFileName}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setExplainCandidate(c)}
                          title="Explain My Rank"
                          className="inline-flex items-center gap-1 font-mono font-semibold text-slate-900 tabular-nums hover:text-blue-700 dark:text-white dark:hover:text-blue-400"
                        >
                          <span>{c.score.overall}%</span>
                          <HelpCircle className="h-3.5 w-3.5 text-slate-400" />
                        </button>
                      </td>
                      {columns.skills && (
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {c.score.mandatoryMetCount}/{c.score.mandatoryTotalCount} ({c.score.mandatorySkills}%)
                        </td>
                      )}
                      {columns.experience && (
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {c.totalExperienceYears}y
                        </td>
                      )}
                      {columns.education && (
                        <td className="px-3 py-3 text-slate-600 dark:text-slate-400">{c.educationLabel}</td>
                      )}
                      {columns.projects && (
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {c.projects.length}
                        </td>
                      )}
                      {columns.missing && (
                        <td className="max-w-[190px] px-3 py-3">
                          {c.score.missingMandatory.length === 0 ? (
                            <span className="font-medium text-emerald-700 dark:text-emerald-400">All met</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 truncate text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              <span className="truncate">{c.score.missingMandatory.slice(0, 2).join(', ')}
                                {c.score.missingMandatory.length > 2 ? ` +${c.score.missingMandatory.length - 2}` : ''}
                              </span>
                            </span>
                          )}
                        </td>
                      )}
                      {columns.status && (
                        <td className="px-3 py-3 capitalize text-slate-600 dark:text-slate-400">
                          {c.processingStatus}
                        </td>
                      )}
                      {columns.review && (
                        <td className="px-3 py-3">
                          <select
                            aria-label={`Review status for ${c.name}`}
                            value={c.reviewStatus}
                            onChange={(e) => handleQuickShortlist(c, e.target.value as ReviewStatus)}
                            className="rounded border border-slate-200 bg-transparent px-1.5 py-1 text-[11px] font-medium text-slate-800 outline-none dark:border-slate-700 dark:text-slate-200"
                          >
                            {Object.entries(REVIEW_LABELS).map(([val, label]) => (
                              <option key={val} value={val} className="dark:bg-slate-900">
                                {label}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenCandidate(c.id)}
                          className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <span className="tabular-nums">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Explain My Rank Modal */}
      {explainCandidate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="explain-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="explain-modal-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                  Explain My Rank — {explainCandidate.name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Rank #{explainCandidate.rank ?? '—'} · Overall Match {explainCandidate.score.overall}% (not a hiring probability)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExplainCandidate(null)}
                aria-label="Close explanation dialog"
                className="text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-2.5 text-xs">
              {[
                { label: 'Mandatory Skills Coverage', val: explainCandidate.score.mandatorySkills },
                { label: 'Preferred Skills Coverage', val: explainCandidate.score.preferredSkills },
                { label: 'TF-IDF Semantic Similarity', val: explainCandidate.score.semanticSimilarity },
                { label: 'Relevant Experience', val: explainCandidate.score.experience },
                { label: 'Education Relevance', val: explainCandidate.score.education },
                { label: 'Projects & Certifications', val: explainCandidate.score.projectsAndCerts },
              ].map((row) => (
                <div key={row.label}>
                  <div className="mb-1 flex justify-between text-slate-700 dark:text-slate-300">
                    <span>{row.label}</span>
                    <span className="font-mono font-medium tabular-nums">{row.val}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className="h-full bg-blue-600" style={{ width: `${row.val}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Score Reasoning</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-600 dark:text-slate-300">
                {explainCandidate.score.explanation.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = explainCandidate.id;
                  setExplainCandidate(null);
                  onOpenCandidate(id);
                }}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                Inspect Evidence Mapping
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
