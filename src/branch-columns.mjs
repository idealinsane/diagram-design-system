// Layout in grid units. Node IDs are opaque: use graph order, not declaration
// order or label similarity. Semantic matches are supplied as [upper, lower].
export function branchColumns(main, other, edges, columnPairs) {
  const upper = new Map(main.map((id, i) => [id, i]));
  const lower = new Set(other);
  if (upper.size !== main.length || other.length !== lower.size || other.some(n => upper.has(n))) {
    throw Error('Branch lanes must have distinct node IDs');
  }
  const prev = new Map(), next = new Map();
  // Complex secondary graphs belong to the general flow router.
  for (const {from, to} of edges) {
    if (lower.has(to)) {
      if (prev.has(to)) return null;
      prev.set(to, from);
    }
    if (lower.has(from)) {
      if (next.has(from)) return null;
      next.set(from, to);
    }
  }
  const branches = [], seen = new Set();
  for (const first of other) {
    if (lower.has(prev.get(first))) continue;
    const split = prev.get(first), lane = [];
    let id = first;
    while (lower.has(id)) {
      if (seen.has(id)) return null;
      seen.add(id);
      lane.push(id);
      id = next.get(id);
    }
    const join = id;
    if (split == null && join == null) return null;
    const start = split == null ? -1 : upper.get(split);
    const end = join == null ? main.length : upper.get(join);
    if (!(start < end)) return null;
    branches.push({split, join, start, end, top: main.slice(start+1, end), lane, pairs: []});
  }
  if (seen.size !== other.length) return null;
  branches.sort((a,b) => a.start - b.start);
  if (branches.some((b,i) => i && b.start < branches[i-1].end)) return null;

  if (columnPairs !== undefined && !Array.isArray(columnPairs)) throw Error('column_pairs must be an array');
  for (const pair of columnPairs ?? []) {
    if (!Array.isArray(pair) || pair.length !== 2) throw Error('Expected [mainID, branchID] in column_pairs');
    const b = branches.find(x => x.lane.includes(pair[1]) && x.top.includes(pair[0]));
    if (!b) throw Error('column_pairs must match nodes on opposite sides of the same fork: '+pair.join(', '));
    b.pairs.push([b.top.indexOf(pair[0]), b.lane.indexOf(pair[1])]);
  }

  // Treat each matched pair as a shared column. Between pairs the longer
  // side sets the distance, leaving real gaps rather than invented steps.
  const cols = new Map();
  let cursor = 0, col = 0;
  for (const b of branches) {
    const {top, lane, pairs} = b;
    while (cursor <= b.start) cols.set(main[cursor++], col++);
    if (!pairs.length && top.length) {
      if (b.split != null) pairs.push([0,0]);
      if (b.join != null && (b.split == null || (top.length > 1 && lane.length > 1))) {
        pairs.push([top.length-1, lane.length-1]);
      }
    }
    pairs.sort((a,b) => a[0]-b[0]);
    let i = -1, j = -1, base = col-1;
    for (const [u,v] of [...pairs, [top.length,lane.length]]) {
      if (u <= i || v <= j) throw Error('column_pairs must be one-to-one and preserve both path orders');
      const span = Math.max(u-i, v-j);
      for (let k=i+1; k<=u && k<top.length; k++) cols.set(top[k], base+Math.round((k-i)*span/(u-i)));
      for (let k=j+1; k<=v && k<lane.length; k++) cols.set(lane[k], base+Math.round((k-j)*span/(v-j)));
      i=u; j=v; base+=span;
    }
    cursor=b.end; col=base;
  }
  while (cursor < main.length) cols.set(main[cursor++], col++);
  return {cols, branches};
}
