import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMLStudioPayload, findSimilarCandidatesKNN, runKMeansClustering } from './ml';
import { store } from '../store';

test('runKMeansClustering groups demo candidates into finite PCA 2D coordinates', () => {
  const candidates = store.data.candidates.filter((c) => c.processingStatus === 'completed');
  const res = runKMeansClustering(candidates, 4);
  assert.equal(res.points.length, candidates.length);
  assert.ok(res.summaries.length >= 1);
  for (const pt of res.points) {
    assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y));
  }
});

test('findSimilarCandidatesKNN returns K distinct neighbors excluding target', () => {
  const candidates = store.data.candidates.filter((c) => c.processingStatus === 'completed');
  const target = candidates[0];
  const neighbors = findSimilarCandidatesKNN(target.id, candidates, 3);
  assert.equal(neighbors.length, 3);
  assert.ok(neighbors.every((n) => n.candidate.id !== target.id));
});

test('buildMLStudioPayload computes valid evaluation metrics and ranking metrics', () => {
  const candidates = store.data.candidates.filter((c) => c.processingStatus === 'completed');
  const payload = buildMLStudioPayload(candidates);
  assert.ok(payload.evaluations.length === 5);
  for (const m of payload.evaluations) {
    const total = m.confusionMatrix.tp + m.confusionMatrix.fp + m.confusionMatrix.tn + m.confusionMatrix.fn;
    assert.equal(total, payload.datasetInfo.testSize);
    assert.ok(m.accuracy >= 0 && m.accuracy <= 1);
    assert.ok(m.aucRoc >= 0 && m.aucRoc <= 1);
  }
  assert.ok(payload.rankingMetrics.ndcgAt5 >= 0 && payload.rankingMetrics.ndcgAt5 <= 1);
});
