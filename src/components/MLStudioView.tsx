import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { api } from '../lib/api';
import type { MLStudioPayload } from '../types/domain';

interface MLStudioViewProps {
  sessionId: string | null;
}

const CLUSTER_COLORS = ['#2563eb', '#15803d', '#d97706', '#6d28d9', '#0f172a'];

export function MLStudioView({ sessionId }: MLStudioViewProps) {
  const [data, setData] = useState<MLStudioPayload | null>(null);
  const [selectedModelIdx, setSelectedModelIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // DSA Explorers: Trie Autocomplete & SkillGraph BFS
  const [trieQuery, setTrieQuery] = useState('py');
  const [trieResults, setTrieResults] = useState<string[]>([]);
  const [graphSkill, setGraphSkill] = useState('AWS');
  const [graphNeighbors, setGraphNeighbors] = useState<Array<{ skill: string; weight: number; distance: number }>>([]);

  useEffect(() => {
    if (!sessionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .getMLStudio(sessionId)
      .then((res) => {
        setData(res);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load ML analytics.'))
      .finally(() => setLoading(false));
  }, [sessionId]);

  useEffect(() => {
    if (!trieQuery.trim()) {
      setTrieResults([]);
      return;
    }
    const t = setTimeout(() => {
      api.suggestSkills(trieQuery).then((r) => setTrieResults(r.suggestions)).catch(() => {});
    }, 120);
    return () => clearTimeout(t);
  }, [trieQuery]);

  useEffect(() => {
    if (!graphSkill.trim()) return;
    api.getSkillGraph(graphSkill).then((r) => setGraphNeighbors(r.related)).catch(() => {});
  }, [graphSkill]);

  if (!sessionId) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Select a screening session to explore K-Means clusters, PCA 2D projection, and honest model evaluations.
      </div>
    );
  }

  if (loading) {
    return <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />;
  }

  if (error || !data) {
    return <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error}</div>;
  }

  const selectedModel = data.evaluations[selectedModelIdx] ?? data.evaluations[0];
  const cm = selectedModel.confusionMatrix;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          ML Evaluation & DSA Studio
        </h2>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {data.datasetInfo.sourceLabel}
        </p>
      </div>

      {/* Classification Comparison Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Supervised Model Evaluation (Stratified 70/30 Split)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Train: {data.datasetInfo.trainSize} samples · Test: {data.datasetInfo.testSize} samples · Scaling fitted only on training set
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Click a row to inspect confusion matrix
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Model</th>
                <th className="px-4 py-2.5 text-right font-medium">Accuracy</th>
                <th className="px-4 py-2.5 text-right font-medium">Precision</th>
                <th className="px-4 py-2.5 text-right font-medium">Recall</th>
                <th className="px-4 py-2.5 text-right font-medium">F1 Score</th>
                <th className="px-4 py-2.5 text-right font-medium">Specificity</th>
                <th className="px-4 py-2.5 text-right font-medium">AUC-ROC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.evaluations.map((m, idx) => (
                <tr
                  key={m.modelName}
                  onClick={() => setSelectedModelIdx(idx)}
                  className={`cursor-pointer transition-colors ${
                    idx === selectedModelIdx
                      ? 'bg-blue-50/70 dark:bg-blue-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">{m.modelName}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{(m.accuracy * 100).toFixed(1)}%</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{(m.precision * 100).toFixed(1)}%</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{(m.recall * 100).toFixed(1)}%</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{(m.f1 * 100).toFixed(1)}%</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{(m.specificity * 100).toFixed(1)}%</td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">{m.aucRoc.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Model Details: Confusion Matrix + Ranking Metrics + Feature Importance */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Confusion Matrix — {selectedModel.modelName}
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{selectedModel.note}</p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/40">
              <p className="text-emerald-700 dark:text-emerald-400">True Positive</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-900 dark:text-emerald-200">{cm.tp}</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/40">
              <p className="text-amber-700 dark:text-amber-400">False Positive</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-900 dark:text-amber-200">{cm.fp}</p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900/50 dark:bg-red-950/40">
              <p className="text-red-700 dark:text-red-400">False Negative</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-red-900 dark:text-red-200">{cm.fn}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
              <p className="text-slate-600 dark:text-slate-400">True Negative</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">{cm.tn}</p>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
              Ranking Metrics (Separate from Classification)
            </h4>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs tabular-nums">
              <span className="text-slate-600 dark:text-slate-400">Precision@5</span>
              <span className="text-right font-mono font-semibold">{data.rankingMetrics.precisionAt5.toFixed(3)}</span>
              <span className="text-slate-600 dark:text-slate-400">Recall@5</span>
              <span className="text-right font-mono font-semibold">{data.rankingMetrics.recallAt5.toFixed(3)}</span>
              <span className="text-slate-600 dark:text-slate-400">NDCG@5</span>
              <span className="text-right font-mono font-semibold">{data.rankingMetrics.ndcgAt5.toFixed(3)}</span>
              <span className="text-slate-600 dark:text-slate-400">Precision@10</span>
              <span className="text-right font-mono font-semibold">{data.rankingMetrics.precisionAt10.toFixed(3)}</span>
              <span className="text-slate-600 dark:text-slate-400">NDCG@10</span>
              <span className="text-right font-mono font-semibold">{data.rankingMetrics.ndcgAt10.toFixed(3)}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {selectedModel.decisionRules
              ? 'Decision Tree Interpretable Split Rules'
              : 'Feature Importance (Supporting Information, Not Causation)'}
          </h3>
          {selectedModel.decisionRules ? (
            <ul className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
              {selectedModel.decisionRules.map((rule, i) => (
                <li key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-xs dark:border-slate-800 dark:bg-slate-950">
                  {rule}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={selectedModel.featureImportances || data.evaluations[0].featureImportances || []}
                  layout="vertical"
                  margin={{ left: 16, right: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis type="number" tick={{ fontSize: 11 }} stroke="#64748b" />
                  <YAxis type="category" dataKey="feature" tick={{ fontSize: 11 }} stroke="#64748b" width={150} />
                  <Tooltip />
                  <Bar dataKey="importance" name="Relative Weight" fill="#2563eb" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* K-Means Clustering + 2D PCA Projection on Current Screening Session */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                K-Means Skill Clusters (2D PCA Projection)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Groups candidates by profile similarity — exploratory only, not quality rankings.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              Variance: PC1 {(data.pcaVarianceExplained.pc1 * 100).toFixed(0)}% · PC2 {(data.pcaVarianceExplained.pc2 * 100).toFixed(0)}%
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis type="number" dataKey="x" name="PC1" tick={{ fontSize: 11 }} stroke="#64748b" />
                <YAxis type="number" dataKey="y" name="PC2" tick={{ fontSize: 11 }} stroke="#64748b" />
                <ZAxis type="number" dataKey="score" range={[50, 180]} name="Match Score" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  formatter={(value: unknown, name: unknown) => [String(value), String(name)]}
                />
                {data.clusterSummaries.map((cs, idx) => (
                  <Scatter
                    key={cs.id}
                    name={cs.label}
                    data={data.clusters.filter((p) => p.clusterId === cs.id)}
                    fill={CLUSTER_COLORS[idx % CLUSTER_COLORS.length]}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Cluster Summaries</h3>
          <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
            {data.clusterSummaries.map((cs, idx) => (
              <div key={cs.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold" style={{ color: CLUSTER_COLORS[idx % CLUSTER_COLORS.length] }}>
                    {cs.label}
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums dark:text-slate-400">
                    {cs.count} candidates
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {cs.topSkills.join(' · ') || 'Mixed skill set'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live DSA Explorers (SkillTrie & SkillGraph BFS) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            SkillTrie Prefix Autocomplete — O(L)
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Live lookup into the server-side skill prefix tree supporting canonical terms and synonyms.
          </p>
          <input
            type="text"
            aria-label="Search skill prefix in Trie"
            value={trieQuery}
            onChange={(e) => setTrieQuery(e.target.value)}
            placeholder="Type prefix (e.g. py, po, ki, aws)..."
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950"
          />
          <p className="mt-3 text-xs text-slate-700 dark:text-slate-300">
            {trieResults.length > 0 ? trieResults.join(' · ') : 'No matching skill prefix.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Weighted SkillGraph BFS — Hidden Talent Explorer
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Explores adjacent equivalent technologies within 2 hops without treating unrelated skills as equal.
          </p>
          <div className="mt-3 flex gap-2">
            <select
              aria-label="Select seed skill for graph BFS"
              value={graphSkill}
              onChange={(e) => setGraphSkill(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-950"
            >
              {['AWS', 'PostgreSQL', 'React', 'Python', 'FastAPI', 'Machine Learning', 'Docker', 'Playwright', 'Cybersecurity'].map(
                (s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                )
              )}
            </select>
          </div>
          <div className="mt-3 space-y-1.5 text-xs">
            {graphNeighbors.length === 0 ? (
              <p className="text-slate-500">No strong adjacent edges found.</p>
            ) : (
              graphNeighbors.slice(0, 6).map((n) => (
                <div key={n.skill} className="flex justify-between text-slate-700 dark:text-slate-300">
                  <span className="capitalize">{n.skill}</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    weight {n.weight} · {n.distance} hop{n.distance > 1 ? 's' : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
