import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type { AuditLogEntry, ScreeningSession } from '../types/domain';

interface AuditViewProps {
  sessions: ScreeningSession[];
  onSessionDeleted: (id: string) => void;
}

export function AuditView({ sessions, onSessionDeleted }: AuditViewProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .getAuditLogs()
      .then((res) => setLogs(res.logs))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load audit logs.'))
      .finally(() => setLoading(false));
  }, [sessions.length]);

  const handleDeleteBatch = async (id: string) => {
    try {
      await api.deleteScreening(id);
      onSessionDeleted(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete batch.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Audit Trail & Data Retention
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Every criteria update, weight adjustment, batch upload, shortlist action, and export is logged for accountability.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* Retention Controls */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Screening Batch Retention Controls
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Delete a screening session and all associated candidate records permanently.
          </p>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {sessions.length === 0 ? (
            <p className="px-5 py-4 text-xs text-slate-500">No screening sessions stored.</p>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{s.name}</p>
                  <p className="text-slate-500 tabular-nums dark:text-slate-400">
                    {s.totalUploaded} files · Model {s.modelVersion} · Started {new Date(s.startedAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteBatch(s.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Batch</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Activity Audit Log</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Actor</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    Loading audit logs...
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap tabular-nums dark:text-slate-400">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap dark:text-slate-100">
                      {entry.actor}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap dark:text-slate-300">
                      {entry.action}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{entry.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
