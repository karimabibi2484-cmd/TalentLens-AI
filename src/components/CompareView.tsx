import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import type { CandidateRecord, JobDescription } from '../types/domain';

interface CompareViewProps {
  sessionId: string | null;
  candidateIds: string[];
  fairMode: boolean;
  onOpenCandidate: (id: string) => void;
}

const COLORS = ['#2563eb', '#0f172a', '#15803d', '#d97706', '#6d28d9'];

export function CompareView({ sessionId, candidateIds, fairMode, onOpenCandidate }: CompareViewProps) {
  const [candidates, setCandidates] = useState<CandidateRecord[]>([]);
  const [job, setJob] = useState<JobDescription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sessionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .compareCandidates(sessionId, candidateIds, fairMode)
      .then((res) => {
        setCandidates(res.candidates);
        setJob(res.job);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load comparison.'))
      .finally(() => setLoading(false));
  }, [sessionId, candidateIds.join(','), fairMode]);

  if (!sessionId) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Select a screening session to compare up to 5 candidates side by side.
      </div>
    );
  }

  if (loading) {
    return <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />;
  }

  if (error) {
    return <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error}</div>;
  }

  const chartData = [
    'Overall',
    'Mandatory',
    'Preferred',
    'TF-IDF Sim',
    'Experience',
    'Education',
  ].map((metric) => {
    const row: Record<string, string | number> = { metric };
    candidates.forEach((c) => {
      const value =
        metric === 'Overall'
          ? c.score.overall
          : metric === 'Mandatory'
          ? c.score.mandatorySkills
          : metric === 'Preferred'
          ? c.score.preferredSkills
          : metric === 'TF-IDF Sim'
          ? c.score.semanticSimilarity
          : metric === 'Experience'
          ? c.score.experience
          : c.score.education;
      row[c.name] = value;
    });
    return row;
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Side-by-Side Comparison
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {candidateIds.length > 0
            ? `Comparing ${candidates.length} selected finalists`
            : `Showing top ${candidates.length} candidates from this batch (select up to 5 in Candidates table to customize).`}
          {job ? ` · ${job.title}` : ''}
        </p>
      </div>

      {/* Grouped Score Comparison Chart */}
      {candidates.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">Component Score Comparison</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="metric" tick={{ fontSize: 12 }} stroke="#64748b" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} stroke="#64748b" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {candidates.map((c, idx) => (
                  <Bar key={c.id} dataKey={c.name} fill={COLORS[idx % COLORS.length]} radius={[3, 3, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Comparison Matrix Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="w-44 px-4 py-3 font-medium text-slate-500 dark:text-slate-400">Criteria</th>
                {candidates.map((c) => (
                  <th key={c.id} className="min-w-[180px] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenCandidate(c.id)}
                      className="text-left text-sm font-semibold text-slate-900 hover:text-blue-700 dark:text-white dark:hover:text-blue-400"
                    >
                      {c.name}
                    </button>
                    <p className="font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                      Rank #{c.rank ?? '—'} · {c.score.overall}%
                    </p>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              <tr>
                <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Mandatory Met</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-4 py-3 font-mono tabular-nums">
                    {c.score.mandatoryMetCount}/{c.score.mandatoryTotalCount} ({c.score.mandatorySkills}%)
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Missing Mandatory</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-4 py-3">
                    {c.score.missingMandatory.length === 0 ? (
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">None</span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400">
                        {c.score.missingMandatory.join(', ')}
                      </span>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Experience</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-4 py-3 font-mono tabular-nums">
                    {c.totalExperienceYears} yrs
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Education</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-4 py-3 text-slate-700 dark:text-slate-300">
                    {c.educationLabel}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Certifications</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-4 py-3 text-slate-600 dark:text-slate-400">
                    {c.certifications.join(', ') || 'None detected'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Projects</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-4 py-3 font-mono tabular-nums">
                    {c.projects.length} projects
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Top Skills</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {c.skills.slice(0, 7).map((s) => s.name).join(' · ') || '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Review Status</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-4 py-3 capitalize text-slate-800 dark:text-slate-200">
                    {c.reviewStatus.replace('_', ' ')}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
