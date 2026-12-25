import { useEffect, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import type { ScreeningSession } from '../types/domain';

interface ProcessingStatusPayload {
  session: ScreeningSession;
  remaining: number;
  progressPct: number;
  estimatedSecondsRemaining: number | null;
  failedFiles: Array<{ id: string; fileName: string; errorMessage: string }>;
  queuePending: number;
  queueRunning: number;
}

interface ProcessingViewProps {
  sessionId: string | null;
  onOpenResults: (sessionId: string) => void;
  onOpenUpload: () => void;
}

export function ProcessingView({ sessionId, onOpenResults, onOpenUpload }: ProcessingViewProps) {
  const [status, setStatus] = useState<ProcessingStatusPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchStatus = async () => {
    if (!sessionId) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.getScreeningStatus(sessionId);
      setStatus(res);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch processing status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    void fetchStatus();
  }, [sessionId]);

  // Real polling only while active jobs remain in queue
  useEffect(() => {
    if (!sessionId || !status) return;
    if (status.remaining === 0 && status.session.status !== 'processing') return;
    const timer = setInterval(() => {
      void fetchStatus();
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionId, status?.remaining, status?.session.status]);

  if (!sessionId) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-base font-semibold text-slate-900 dark:text-white">No screening session selected</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Start a bulk upload to monitor real-time queue progress.
        </p>
        <button
          type="button"
          onClick={onOpenUpload}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Go to Bulk Upload
        </button>
      </div>
    );
  }

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />;
  }

  if (error || !status) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
        {error || 'Unable to load session status.'}
      </div>
    );
  }

  const { session } = status;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {session.name}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {session.jobTitle} · {session.company}
            {session.isDemo ? ' · Demo batch' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchStatus()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenResults(session.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <span>View Ranked Candidates</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Real Progress Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Overall Batch Progress
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {status.remaining > 0
                ? `Active FIFO processing (${status.queueRunning} workers running, ${status.queuePending} waiting in global queue).`
                : 'Queue completed. You may navigate away and return anytime without losing status.'}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {status.progressPct}%
            </p>
            {status.estimatedSecondsRemaining !== null && (
              <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                Est. ~{status.estimatedSecondsRemaining}s remaining
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className={`h-full transition-all duration-300 ${
              session.failed > 0 && status.remaining === 0 ? 'bg-amber-500' : 'bg-blue-600'
            }`}
            style={{ width: `${status.progressPct}%` }}
          />
        </div>

        <div className="mt-6 grid gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-4 lg:grid-cols-7 dark:border-slate-800 dark:bg-slate-800">
          {[
            { label: 'Uploaded', value: session.totalUploaded, color: 'text-slate-900 dark:text-white' },
            { label: 'Queued', value: session.queued, color: 'text-slate-700 dark:text-slate-300' },
            { label: 'Processing', value: session.processing, color: 'text-blue-700 dark:text-blue-400' },
            { label: 'Completed', value: session.completed, color: 'text-emerald-700 dark:text-emerald-400' },
            { label: 'Failed', value: session.failed, color: 'text-red-700 dark:text-red-400' },
            { label: 'Duplicates', value: session.duplicateCount, color: 'text-amber-700 dark:text-amber-400' },
            { label: 'Remaining', value: status.remaining, color: 'text-slate-900 dark:text-white' },
          ].map((stat) => (
            <div key={stat.label} className="bg-white p-3.5 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
              <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${stat.color}`}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Isolated Failures */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Extraction Errors ({status.failedFiles.length})
          </h3>
          {status.failedFiles.length > 0 && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Upload replacements
            </button>
          )}
        </div>
        {status.failedFiles.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
            No extraction failures recorded in this screening batch.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {status.failedFiles.map((f) => (
              <div key={f.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                  {f.fileName}
                </span>
                <span className="text-xs text-red-700 dark:text-red-400">{f.errorMessage}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
