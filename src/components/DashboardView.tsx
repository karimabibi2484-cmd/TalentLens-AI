import { useEffect, useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import type { DashboardAnalytics } from '../types/domain';
import type { WorkspaceTab } from './WorkspaceShell';

interface DashboardViewProps {
  fairMode: boolean;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenSession: (sessionId: string, targetTab: WorkspaceTab) => void;
  onOpenCandidate: (candidateId: string) => void;
}

export function DashboardView({
  fairMode,
  onNavigate,
  onOpenSession,
  onOpenCandidate,
}: DashboardViewProps) {
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Recruitment Overview
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Live database statistics across screening sessions, processed resumes, and shortlisted candidates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          <span>Quick Start Screening</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
        <div className="bg-white p-5 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Screening Sessions</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {data.totalSessions}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Resumes Processed</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {data.totalResumesProcessed}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Candidates Shortlisted</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {data.totalShortlisted}
          </p>
        </div>
        <div className="bg-white p-5 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg. Time per Resume</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {data.avgProcessingTimeSec}s
          </p>
        </div>
      </div>

      {/* Main Split: Chart + Saved Jobs */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Processing Activity</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">Processed vs Shortlisted by Date</span>
          </div>
          {data.activityTimeline.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              Upload a resume batch to see processing activity.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.activityTimeline} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#64748b" />
                  <YAxis tick={{ fontSize: 12 }} stroke="#64748b" allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="processed" name="Processed" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={48} />
                  <Bar dataKey="shortlisted" name="Shortlisted" fill="#15803d" radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Saved Job Descriptions</h3>
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Manage all
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {data.savedJobs.length === 0 ? (
              <p className="py-6 text-sm text-slate-500">No job descriptions saved yet.</p>
            ) : (
              data.savedJobs.slice(0, 4).map((job) => (
                <div key={job.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{job.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {job.company} · {job.mandatorySkills.length} mandatory · {job.minExperienceYears}+ yrs
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Split: Recent Sessions + Top Ranked Candidates */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">Recent Screening Sessions</h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {data.recentSessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{s.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {s.completed} processed · {s.duplicateCount} duplicates · {s.failed} errors
                    {s.isDemo ? ' · Demo batch' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSession(s.id, 'candidates')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <span>Results</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">Top Ranked Candidates</h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {data.topCandidates.length === 0 ? (
              <p className="py-6 text-sm text-slate-500">No candidates processed yet.</p>
            ) : (
              data.topCandidates.slice(0, 5).map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenCandidate(c.id)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left transition-colors first:pt-0 last:pb-0 hover:text-blue-700 dark:hover:text-blue-400"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {fairMode ? `Candidate #${idx + 1}` : c.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {c.jobTitle} · {c.totalExperienceYears} yrs · {c.educationLabel}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-white">
                    {c.score.overall}%
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
