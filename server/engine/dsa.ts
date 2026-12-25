/**
 * TalentLens AI — Data Structures & Algorithms Performance Engine
 * Real structures actively used by the resume screening pipeline:
 *  - MaxHeap (Top-K retrieval in O(N log K))
 *  - SkillTrie (prefix-based O(L) skill & candidate autocomplete)
 *  - SkillGraph (weighted BFS for semantic skill families & hidden talent discovery)
 *  - binarySearchScoreRange (O(log N) range filtering on sorted score arrays)
 *  - LRUCache (O(1) caching of parsed JDs, vectors, and filtered results)
 *  - TaskQueue (FIFO producer-consumer async queue with bounded concurrency & isolation)
 */

export class MaxHeap<T> {
  private heap: T[] = [];
  private readonly compare: (a: T, b: T) => number;

  constructor(compare: (a: T, b: T) => number) {
    this.compare = compare;
  }

  get size(): number {
    return this.heap.length;
  }

  push(value: T): void {
    this.heap.push(value);
    this.siftUp(this.heap.length - 1);
  }

  pop(): T | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  peek(): T | undefined {
    return this.heap[0];
  }

  /**
   * Returns Top-K items in descending priority order in O(N log K) time
   * when used with a min-heap comparator, or O(N + K log N) with max-heap.
   */
  static topK<U>(items: U[], k: number, scoreFn: (item: U) => number): U[] {
    if (k <= 0 || items.length === 0) return [];
    const targetK = Math.min(k, items.length);
    const minHeap = new MaxHeap<{ item: U; score: number }>((a, b) => b.score - a.score);

    for (const item of items) {
      const score = scoreFn(item);
      if (minHeap.size < targetK) {
        minHeap.push({ item, score });
      } else if (score > minHeap.peek()!.score) {
        minHeap.pop();
        minHeap.push({ item, score });
      }
    }

    const result: U[] = [];
    while (minHeap.size > 0) {
      result.push(minHeap.pop()!.item);
    }
    return result.reverse();
  }

  private siftUp(index: number): void {
    let i = index;
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (this.compare(this.heap[i], this.heap[parent]) > 0) {
        [this.heap[i], this.heap[parent]] = [this.heap[parent], this.heap[i]];
        i = parent;
      } else {
        break;
      }
    }
  }

  private siftDown(index: number): void {
    let i = index;
    const n = this.heap.length;
    while (true) {
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      let largest = i;

      if (left < n && this.compare(this.heap[left], this.heap[largest]) > 0) {
        largest = left;
      }
      if (right < n && this.compare(this.heap[right], this.heap[largest]) > 0) {
        largest = right;
      }
      if (largest !== i) {
        [this.heap[i], this.heap[largest]] = [this.heap[largest], this.heap[i]];
        i = largest;
      } else {
        break;
      }
    }
  }
}

interface TrieNode {
  children: Map<string, TrieNode>;
  isEnd: boolean;
  values: string[];
}

export class SkillTrie {
  private readonly root: TrieNode = { children: new Map(), isEnd: false, values: [] };

  insert(term: string): void {
    const normalized = term.trim().toLowerCase();
    if (!normalized) return;
    let node = this.root;
    for (const ch of normalized) {
      let next = node.children.get(ch);
      if (!next) {
        next = { children: new Map(), isEnd: false, values: [] };
        node.children.set(ch, next);
      }
      node = next;
    }
    node.isEnd = true;
    if (!node.values.includes(term)) {
      node.values.push(term);
    }
  }

  searchPrefix(prefix: string, limit = 10): string[] {
    const normalized = prefix.trim().toLowerCase();
    if (!normalized) return [];
    let node: TrieNode | undefined = this.root;
    for (const ch of normalized) {
      node = node.children.get(ch);
      if (!node) return [];
    }
    const results: string[] = [];
    const stack: TrieNode[] = [node];
    while (stack.length > 0 && results.length < limit) {
      const current = stack.pop()!;
      if (current.isEnd) {
        for (const v of current.values) {
          if (results.length < limit) results.push(v);
        }
      }
      for (const child of current.children.values()) {
        stack.push(child);
      }
    }
    return results;
  }
}

export interface GraphNeighbor {
  skill: string;
  weight: number;
  distance: number;
}

export class SkillGraph {
  private readonly adj = new Map<string, Array<{ to: string; weight: number }>>();

  addEdge(a: string, b: string, weight: number): void {
    const ka = a.trim().toLowerCase();
    const kb = b.trim().toLowerCase();
    if (!ka || !kb || ka === kb) return;
    if (!this.adj.has(ka)) this.adj.set(ka, []);
    if (!this.adj.has(kb)) this.adj.set(kb, []);

    const listA = this.adj.get(ka)!;
    if (!listA.some((e) => e.to === kb)) listA.push({ to: kb, weight });

    const listB = this.adj.get(kb)!;
    if (!listB.some((e) => e.to === ka)) listB.push({ to: ka, weight });
  }

  /**
   * Breadth-First Search up to maxDepth hops with minimum cumulative weight
   * so unrelated skills are never treated as equivalent.
   */
  findRelated(skill: string, maxDepth = 2, minWeight = 0.4): GraphNeighbor[] {
    const start = skill.trim().toLowerCase();
    if (!this.adj.has(start)) return [];

    const visited = new Map<string, number>([[start, 1]]);
    const queue: Array<{ node: string; depth: number; weight: number }> = [
      { node: start, depth: 0, weight: 1 },
    ];
    const results: GraphNeighbor[] = [];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current.depth >= maxDepth) continue;

      const neighbors = this.adj.get(current.node) ?? [];
      for (const edge of neighbors) {
        const nextWeight = Number((current.weight * edge.weight).toFixed(3));
        if (nextWeight < minWeight) continue;
        const prevBest = visited.get(edge.to) ?? 0;
        if (nextWeight > prevBest) {
          visited.set(edge.to, nextWeight);
          results.push({ skill: edge.to, weight: nextWeight, distance: current.depth + 1 });
          queue.push({ node: edge.to, depth: current.depth + 1, weight: nextWeight });
        }
      }
    }

    return results.sort((a, b) => b.weight - a.weight || a.distance - b.distance);
  }
}

/**
 * Binary search over an array sorted ascending by scoreFn.
 * Returns slice of items with minScore <= score <= maxScore in O(log N + M).
 */
export function binarySearchScoreRange<T>(
  sortedAsc: T[],
  minScore: number,
  maxScore: number,
  scoreFn: (item: T) => number
): T[] {
  const n = sortedAsc.length;
  if (n === 0 || minScore > maxScore) return [];

  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (scoreFn(sortedAsc[mid]) < minScore) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const start = lo;

  lo = start;
  hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (scoreFn(sortedAsc[mid]) <= maxScore) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return sortedAsc.slice(start, lo);
}

/**
 * Simple O(1) LRU Cache with explicit key prefix invalidation.
 */
export class LRUCache<V> {
  private readonly cache = new Map<string, V>();
  private readonly capacity: number;

  constructor(capacity = 128) {
    this.capacity = capacity;
  }

  get(key: string): V | undefined {
    if (!this.cache.has(key)) return undefined;
    const value = this.cache.get(key)!;
    this.cache.delete(key);
    this.cache.set(key, value);
    return value;
  }

  set(key: string, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.capacity) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, value);
  }

  invalidateByPrefix(prefix: string): void {
    for (const key of Array.from(this.cache.keys())) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }

  get size(): number {
    return this.cache.size;
  }
}

export interface QueuedTask<T> {
  id: string;
  payload: T;
  attempts: number;
  maxAttempts: number;
}

/**
 * FIFO Producer-Consumer Async Task Queue with bounded concurrency,
 * retries, timeouts, and per-task error isolation so one corrupted resume
 * never halts a 1,500-resume screening batch.
 */
export class TaskQueue<T> {
  private readonly queue: QueuedTask<T>[] = [];
  private activeCount = 0;
  private readonly concurrency: number;
  private readonly timeoutMs: number;
  private readonly worker: (payload: T) => Promise<void>;
  private readonly onError?: (task: QueuedTask<T>, err: unknown) => void;
  private idleWaiters: Array<() => void> = [];

  constructor(opts: {
    concurrency?: number;
    timeoutMs?: number;
    worker: (payload: T) => Promise<void>;
    onError?: (task: QueuedTask<T>, err: unknown) => void;
  }) {
    this.concurrency = Math.max(1, opts.concurrency ?? 4);
    this.timeoutMs = opts.timeoutMs ?? 15000;
    this.worker = opts.worker;
    this.onError = opts.onError;
  }

  enqueue(id: string, payload: T, maxAttempts = 2): void {
    this.queue.push({ id, payload, attempts: 0, maxAttempts });
    this.drain();
  }

  get pending(): number {
    return this.queue.length;
  }

  get running(): number {
    return this.activeCount;
  }

  whenIdle(): Promise<void> {
    if (this.queue.length === 0 && this.activeCount === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.idleWaiters.push(resolve);
    });
  }

  private drain(): void {
    while (this.activeCount < this.concurrency && this.queue.length > 0) {
      const task = this.queue.shift()!;
      this.activeCount += 1;
      void this.runTask(task);
    }
    if (this.queue.length === 0 && this.activeCount === 0) {
      const waiters = this.idleWaiters.splice(0);
      waiters.forEach((fn) => fn());
    }
  }

  private async runTask(task: QueuedTask<T>): Promise<void> {
    task.attempts += 1;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        this.worker(task.payload),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Task timed out after ${this.timeoutMs}ms`)), this.timeoutMs);
        }),
      ]);
    } catch (err) {
      if (task.attempts < task.maxAttempts) {
        this.queue.push(task);
      } else {
        this.onError?.(task, err);
      }
    } finally {
      if (timer) clearTimeout(timer);
      this.activeCount -= 1;
      this.drain();
    }
  }
}
