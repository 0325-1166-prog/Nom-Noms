/* ============================================================
   ds.js – Data structures written from scratch
   (Array algorithms, Linked List, HashSet, Stack, Queue, Tree, Graph)
   ============================================================ */

/* ---------- Linked List (singly) – the customer's bento order ---------- */
class ListNode {
  constructor(data) { this.data = data; this.next = null; }
}

class LinkedList {
  constructor() { this.head = null; this.size = 0; }

  // Insert while keeping the list ordered by cmp -> O(n)
  insertSorted(data, cmp) {
    const node = new ListNode(data);
    if (!this.head || cmp(data, this.head.data) < 0) {
      node.next = this.head;
      this.head = node;
    } else {
      let cur = this.head;
      while (cur.next && cmp(data, cur.next.data) >= 0) cur = cur.next;
      node.next = cur.next;
      cur.next = node;
    }
    this.size++;
  }

  // Delete first node matching pred; returns removed data or null -> O(n)
  remove(pred) {
    if (!this.head) return null;
    if (pred(this.head.data)) {
      const d = this.head.data;
      this.head = this.head.next;
      this.size--;
      return d;
    }
    let cur = this.head;
    while (cur.next && !pred(cur.next.data)) cur = cur.next;
    if (!cur.next) return null;
    const d = cur.next.data;
    cur.next = cur.next.next;
    this.size--;
    return d;
  }

  clear() { this.head = null; this.size = 0; }

  toArray() {
    const out = [];
    for (let c = this.head; c; c = c.next) out.push(c.data);
    return out;
  }
}

/* ---------- HashSet (separate chaining) – allergen filter ---------- */
class HashSet {
  constructor(capacity = 16) {
    this.buckets = Array.from({ length: capacity }, () => []);
    this.size = 0;
  }
  _hash(key) {
    let h = 0;
    for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) % this.buckets.length;
    return h;
  }
  add(key) {                       // returns false if duplicate
    const b = this.buckets[this._hash(key)];
    if (b.includes(key)) return false;
    b.push(key); this.size++;
    return true;
  }
  has(key) { return this.buckets[this._hash(key)].includes(key); }
  delete(key) {
    const b = this.buckets[this._hash(key)];
    const i = b.indexOf(key);
    if (i < 0) return false;
    b.splice(i, 1); this.size--;
    return true;
  }
  values() { return this.buckets.flat(); }
}

/* ---------- Stack (LIFO, array-backed) – undo history ---------- */
class Stack {
  constructor() { this.items = []; }
  push(x) { this.items.push(x); }
  pop() { return this.items.pop(); }
  peek() { return this.items[this.items.length - 1]; }
  isEmpty() { return this.items.length === 0; }
  clear() { this.items = []; }
}

/* ---------- Queue (FIFO, linked nodes) – kitchen order queue ---------- */
class Queue {
  constructor() { this.head = null; this.tail = null; this.size = 0; }
  enqueue(data) {
    const n = new ListNode(data);
    if (this.tail) this.tail.next = n; else this.head = n;
    this.tail = n; this.size++;
  }
  dequeue() {
    if (!this.head) return null;
    const d = this.head.data;
    this.head = this.head.next;
    if (!this.head) this.tail = null;
    this.size--;
    return d;
  }
  isEmpty() { return this.size === 0; }
  toArray() {
    const out = [];
    for (let c = this.head; c; c = c.next) out.push(c.data);
    return out;
  }
}

/* ---------- Tree (general) – Menu > Category > Item ---------- */
class TreeNode {
  constructor(name, data = null) { this.name = name; this.data = data; this.children = []; }
  add(child) { this.children.push(child); return child; }
}

// Depth-first search: collects leaf items whose name contains the query
function dfsSearch(node, query, out = []) {
  if (node.data && node.name.toLowerCase().includes(query)) out.push(node.data);
  for (const child of node.children) dfsSearch(child, query, out);
  return out;
}

function countLeaves(node) {
  if (!node.children.length) return 1;
  return node.children.reduce((s, c) => s + countLeaves(c), 0);
}

/* ---------- Graph (undirected, adjacency list) – dish pairings ---------- */
class Graph {
  constructor() { this.adj = {}; }
  addEdge(a, b) {
    (this.adj[a] = this.adj[a] || []).push(b);
    (this.adj[b] = this.adj[b] || []).push(a);
  }
  neighbors(n) { return this.adj[n] || []; }

  // Breadth-first traversal from several start nodes, up to maxDepth
  bfs(starts, maxDepth) {
    const dist = {}, queue = [];
    starts.forEach((s) => { dist[s] = 0; queue.push(s); });
    while (queue.length) {
      const n = queue.shift();
      if (dist[n] >= maxDepth) continue;
      for (const m of this.neighbors(n)) {
        if (!(m in dist)) { dist[m] = dist[n] + 1; queue.push(m); }
      }
    }
    return dist;
  }
  nodeCount() { return Object.keys(this.adj).length; }
  edgeCount() {
    return Object.values(this.adj).reduce((s, l) => s + l.length, 0) / 2;
  }
}

/* ---------- Array algorithm: stable merge sort -> O(n log n) ---------- */
function mergeSort(arr, cmp) {
  if (arr.length <= 1) return arr;
  const mid = arr.length >> 1;
  const left = mergeSort(arr.slice(0, mid), cmp);
  const right = mergeSort(arr.slice(mid), cmp);
  const out = [];
  let i = 0, j = 0;
  while (i < left.length && j < right.length) {
    out.push(cmp(left[i], right[j]) <= 0 ? left[i++] : right[j++]);
  }
  return out.concat(left.slice(i), right.slice(j));
}