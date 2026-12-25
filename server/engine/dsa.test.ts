import test from 'node:test';
import assert from 'node:assert/strict';
import {
  binarySearchScoreRange,
  LRUCache,
  MaxHeap,
  SkillGraph,
  SkillTrie,
  TaskQueue,
} from './dsa';

test('MaxHeap.topK retrieves top K items in descending score order', () => {
  const items = [
    { name: 'a', score: 42 },
    { name: 'b', score: 91 },
    { name: 'c', score: 77 },
    { name: 'd', score: 99 },
    { name: 'e', score: 55 },
  ];
  const top3 = MaxHeap.topK(items, 3, (x) => x.score);
  assert.deepEqual(
    top3.map((x) => x.name),
    ['d', 'b', 'c']
  );
});

test('SkillTrie returns prefix matches in O(L)', () => {
  const trie = new SkillTrie();
  trie.insert('Python');
  trie.insert('PyTorch');
  trie.insert('Pytest');
  trie.insert('PostgreSQL');
  const matches = trie.searchPrefix('py', 10);
  assert.equal(matches.length, 3);
  assert.ok(matches.includes('Python'));
  assert.ok(matches.includes('PyTorch'));
});

test('SkillGraph BFS finds weighted related skills within hop limit', () => {
  const graph = new SkillGraph();
  graph.addEdge('AWS', 'GCP', 0.72);
  graph.addEdge('GCP', 'Kubernetes', 0.7);
  graph.addEdge('Python', 'Rust', 0.1);
  const rel = graph.findRelated('AWS', 2, 0.45);
  assert.ok(rel.some((n) => n.skill === 'gcp'));
  assert.ok(rel.some((n) => n.skill === 'kubernetes' && n.distance === 2));
  assert.ok(!rel.some((n) => n.skill === 'rust'));
});

test('binarySearchScoreRange filters sorted ascending score arrays accurately', () => {
  const sorted = [10, 25, 40, 55, 70, 85, 95].map((score) => ({ score }));
  const ranged = binarySearchScoreRange(sorted, 40, 85, (x) => x.score);
  assert.deepEqual(
    ranged.map((x) => x.score),
    [40, 55, 70, 85]
  );
});

test('LRUCache supports prefix invalidation', () => {
  const cache = new LRUCache<number>(3);
  cache.set('job:1:a', 1);
  cache.set('job:1:b', 2);
  cache.set('job:2:a', 3);
  cache.invalidateByPrefix('job:1');
  assert.equal(cache.get('job:1:a'), undefined);
  assert.equal(cache.get('job:2:a'), 3);
});

test('TaskQueue respects error isolation and processes remaining tasks', async () => {
  const completed: string[] = [];
  const failed: string[] = [];
  const queue = new TaskQueue<{ id: string; fail?: boolean }>({
    concurrency: 2,
    timeoutMs: 2000,
    worker: async (payload) => {
      if (payload.fail) throw new Error('corrupted file');
      completed.push(payload.id);
    },
    onError: (task) => {
      failed.push(task.id);
    },
  });
  queue.enqueue('t1', { id: 't1' });
  queue.enqueue('bad', { id: 'bad', fail: true }, 1);
  queue.enqueue('t2', { id: 't2' });
  await queue.whenIdle();
  assert.ok(completed.includes('t1') && completed.includes('t2'));
  assert.deepEqual(failed, ['bad']);
});
