// No screen coordinates are accepted in the annotation input. Model units are
// Excalidraw world units. Layer exports use exactly one world-to-view transform.
import { check as ok, isObject } from './data-source.mjs';
import { tidy as clean } from './route-candidates.mjs';
const validId = /^[A-Za-z_][A-Za-z0-9_-]{0,71}$/;
const center = (e) => e.x + e.width / 2;
const r2 = (v) => Math.round(v * 100) / 100;
const unique = (a) => [...new Set(a)];
export const layerTag = 'shared-layout/1';
export const theme = {
  heading: 18.5,
  detail: 15,
  badge: 20,
  radius: 17.5,
  gap: 24,
  pad: 24,
  leading: 3,
  subGap: 4,
  wireGap: 12,
};
const sorted = (a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id, 'en');
const sides = (p, q, pad = 0) => [
  Math.min(p[0], q[0]) - pad,
  Math.min(p[1], q[1]) - pad,
  Math.max(p[0], q[0]) + pad,
  Math.max(p[1], q[1]) + pad,
];
const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const segments = (ps) => ps.slice(1).map((p, i) => [ps[i], p]);
const abs = (e) => e.points.map(([x, y]) => [x + e.x, y + e.y]);
function bounds(e) {
  if (!e.points) return [e.x, e.y, e.x + e.width, e.y + e.height];
  const pts = abs(e),
    xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
function union(rects) {
  return rects.reduce(
    ([x, y, u, v], r) => [Math.min(x, r[0]), Math.min(y, r[1]), Math.max(u, r[2]), Math.max(v, r[3])],
    [Infinity, Infinity, -Infinity, -Infinity]
  );
}
function frame(bounds) {
  const [x, y, u, v] = union(bounds);
  const left = Math.floor(x) - theme.pad,
    top = Math.floor(y) - theme.pad;
  return { left, top, width: Math.ceil(u) + theme.pad - left, height: Math.ceil(v) + theme.pad - top };
}
export function getAssets(elements) {
  const names = new Map(
    elements.filter((t) => t.type === 'text' && t.id.startsWith('name-')).map((t) => [t.id.slice(5), t.text])
  );
  const bound = new Map(
    elements.filter((t) => t.type === 'text' && t.containerId).map((t) => [t.containerId, t.text])
  );
  return elements
    .filter(
      (e) =>
        e.type === 'rectangle' &&
        ((e.groupIds?.includes('node-' + e.id) && names.has(e.id)) || bound.has(e.id))
    )
    .map((e) => ({
      id: e.id,
      label: names.get(e.id) ?? bound.get(e.id),
      x: e.x,
      y: e.y,
      width: e.width,
      height: e.height,
      icon: e.strokeColor === 'transparent',
    }))
    .sort(sorted);
}
export function validateSpec(spec, assets) {
  const allowed = (x, keys) => isObject(x) && Object.keys(x).every((k) => keys.includes(k));
  ok(
    allowed(spec, ['annotations', 'order', 'emphasis', 'presentation']),
    'layers uses annotations and optional order, emphasis, presentation.'
  );
  const presentation = spec.presentation ?? { kind: 'cards' };
  ok(
    isObject(presentation) && (presentation.kind === 'cards' || presentation.kind === 'badges'),
    'layers.presentation must name kind "cards" or "badges".'
  );
  ok(
    allowed(presentation, presentation.kind === 'badges' ? ['kind'] : ['kind', 'layout', 'directionalLeaders']),
    'Unknown presentation setting for ' + presentation.kind + '.'
  );
  if (presentation.kind === 'cards') {
    ok(presentation.layout === undefined || presentation.layout === 'chronological', 'Invalid card layout: ' + presentation.layout);
  }
  const { annotations: a, order } = spec;
  ok(Array.isArray(a) && a.length >= 1 && a.length <= 40, '주석은 1~40개가 필요해.');
  const ids = new Set(),
    known = new Set(assets.map((t) => t.id));
  for (const n of a) {
    ok(
      allowed(n, ['id', 'anchor', 'heading', 'detail']),
      '좌표 대신 id, anchor, heading, detail만 입력해 줘.'
    );
    ok(
      typeof n.id === 'string' && validId.test(n.id) && !ids.has(n.id),
      '주석 ID가 유효하지 않거나 중복돼: ' + n.id
    );
    ids.add(n.id);
    ok(known.has(n.anchor), '자산 ID를 찾을 수 없어: ' + n.anchor);
    ok(
      typeof n.heading === 'string' &&
        n.heading.trim() &&
        n.heading.length <= 240 &&
        (!Object.hasOwn(n, 'detail') || (typeof n.detail === 'string' && n.detail.length <= 650)),
      '주석 제목이나 설명 길이를 확인해 줘: ' + n.id
    );
  }
  if (order !== undefined)
    ok(
      Array.isArray(order) &&
        order.length === ids.size &&
        new Set(order).size === ids.size &&
        order.every((id) => ids.has(id)),
      '분석 단계 순서는 주석 ID를 하나씩 빠짐없이 지정해야 해.'
    );
  ok(presentation.kind !== 'badges' || order !== undefined, 'Badges presentation requires order.');
  const directionalLeaders = presentation.kind === 'cards' ? (presentation.directionalLeaders ?? []) : [];
  ok(
    Array.isArray(directionalLeaders) &&
      new Set(directionalLeaders).size === directionalLeaders.length &&
      directionalLeaders.every((id) => ids.has(id)),
    'directionalLeaders must name distinct annotation IDs.'
  );
  const { emphasis } = spec;
  if (emphasis !== undefined) {
    ok(
      allowed(emphasis, ['heading', 'color']) && ids.has(emphasis.heading),
      'emphasis.heading must name one annotation ID.'
    );
    if (emphasis.color !== undefined)
      ok(
        typeof emphasis.color === 'string' && /^#[0-9a-f]{6}$/i.test(emphasis.color),
        'Use a six-digit hex emphasis color.'
      );
  }
}
// Measure each run in both the editor face and its SVG fallbacks. Keep all
// Unicode graphemes and never squeeze text to a target width.
const graphemes = new Intl.Segmenter('ko', { granularity: 'grapheme' });
function wrap(value, size, max, measure) {
  const runs = [];
  function emit(s) {
    if (!s) return;
    const m = measure(s, size);
    runs.push({ text: s, width: Math.ceil(m.width), height: Math.ceil(m.height), size });
  }
  for (const line of value.trim().split(/\r?\n/)) {
    let run = '';
    for (const word of line.split(/(\s+)/u).filter(Boolean)) {
      if (!word.trim()) {
        if (run) run += word;
        continue;
      }
      if (measure(run + word, size).width <= max) {
        run += word;
        continue;
      }
      emit(run.trimEnd());
      run = '';
      if (measure(word, size).width <= max) {
        run = word;
        continue;
      }
      for (const { segment } of graphemes.segment(word)) {
        if (run && measure(run + segment, size).width > max) {
          emit(run);
          run = '';
        }
        run += segment;
      }
    }
    emit(run.trimEnd());
  }
  return runs;
}
const blockHeight = (a) => a.reduce((s, l, i) => s + l.height + (i ? theme.leading : 0), 0);
// Weighted least-squares projection of preferred centers onto disjoint text
// intervals. Subtracting mandatory spacings reduces this to isotonic regression.
export function pack(slots, left, right) {
  const d = [0],
    blocks = [];
  for (let i = 0; i < slots.length; i++) {
    const t = slots[i];
    if (i) d.push(d[i - 1] + (slots[i - 1].w + t.w) / 2 + theme.gap);
    const weight = t.weight ?? 1;
    blocks.push({ a: i, b: i, total: (t.target - d[i]) * weight, weight });
    while (blocks.length > 1) {
      const r = blocks.at(-1),
        l = blocks.at(-2);
      if (l.total / l.weight <= r.total / r.weight) break;
      l.b = r.b;
      l.total += r.total;
      l.weight += r.weight;
      blocks.pop();
    }
  }
  let lo = left + slots[0].w / 2,
    hi = right - slots.at(-1).w / 2 - d.at(-1);
  if (lo > hi) {
    const m = (lo + hi) / 2;
    lo = m;
    hi = m;
  }
  const output = [];
  for (const b of blocks) {
    const z = Math.max(lo, Math.min(hi, b.total / b.weight));
    for (let i = b.a; i <= b.b; i++) output.push(r2(z + d[i]));
  }
  return output;
}
function makeObstacles(elements, assets) {
  const boxes = [],
    lines = [];
  const inside = new Set(assets.map((n) => 'node-' + n.id));
  for (const e of elements) {
    if (e.id.startsWith('free-group-')) continue;
    const owner = e.groupIds?.find((g) => inside.has(g));
    if (owner && e.type !== 'text' && owner !== 'node-' + e.id) continue;
    if (e.points) for (const [p, q] of segments(abs(e))) lines.push({ id: e.id, rect: sides(p, q, 2) });
    else boxes.push({ id: e.id, rect: bounds(e) });
  }
  return { boxes, lines };
}
// Leaders terminate at semantic ports, never at the nearest-looking icon.
// First try vertical and one-track orthogonal runs. Blocked drops (e.g. a
// network caption over the anchor) can use side channels in the empty gutters.
const band = (pts, pad = 2.5) => segments(pts).map(([a, b]) => sides(a, b, pad));
const intersects = (a, b) => a.some((x) => b.some((y) => overlap(x, y)));
function route(slots, obs, baseTop, ignoreLines = false, allowCrossings = false) {
  const options = new Map(),
    tracks = Math.max(3, slots.length + 1);
  for (const t of slots) {
    const [px, py] = t.pin,
      start = [t.x, t.guideY],
      lo = baseTop - 17,
      rects = obs.boxes.filter((b) => b.id !== t.anchor).map((b) => b.rect);
    const rules = obs.lines.filter((l) => l.id.startsWith('line-'));
    const endY = py - 15,
      lower = ignoreLines ? [] : obs.lines.filter((l) => !l.id.startsWith('line-')).map((x) => x.rect),
      avoid = rects.concat(lower);
    // Decorative zone dividers may be crossed perpendicularly, never followed.
    const clear = (path) =>
      !intersects(band(path, 4), avoid) &&
      !segments(path).some(([a, b]) =>
        rules.some(
          ({ rect: r }) => overlap(sides(a, b, 3), r) && (a[0] === b[0]) === r[2] - r[0] < r[3] - r[1]
        )
      );
    const direct = clear([[px, lo], t.pin]);
    const xs = direct
      ? [px]
      : unique([px, ...avoid.flatMap((b) => [b[0] - 10, b[2] + 10])]).sort(
          (a, b) => Math.abs(a - px) - Math.abs(b - px)
        );
    const paths = [],
      used = new Set();
    const fan = clean([[t.x, t.guideY], [t.x, t.guideY + 20], t.pin]);
    if (fan && fan.length === 3 && clear(fan))
      paths.push({ path: fan, bands: band(fan, 3), cost: 24 + Math.abs(t.x - px) * 0.12 });
    for (const x of xs) {
      const turns = x === px ? [endY] : [endY, py - 9, py - 5, py - 24, py - 32];
      for (const y of turns) {
        const tail = clean([[x, lo], [x, y], [px, y], t.pin]);
        if (!clear(tail)) continue;
        for (let j = 0; j < tracks; j++) {
          const bend = lo - j * theme.wireGap;
          const path = clean([start, [t.x, bend], [x, bend], ...tail]);
          const key = JSON.stringify(path);
          if (used.has(key)) continue;
          used.add(key);
          const cost = path.length * 80 + Math.abs(x - px) * 2 + Math.abs(x - t.x) + Math.abs(endY - y) + j;
          paths.push({ path, bands: band(path, 3), cost });
        }
      }
      if (paths.length > 6 * tracks) break;
    }
    ok(paths.length, '자산까지 지시선을 놓을 수 없어: ' + t.anchor + ' / ' + t.id);
    options.set(
      t.id,
      paths.sort((a, b) => a.cost - b.cost)
    );
  }
  const queue = slots
      .slice()
      .sort((a, b) => options.get(a.id).length - options.get(b.id).length || a.x - b.x),
    done = [];
  let tries = 0;
  function select(i) {
    if (i === queue.length) return true;
    if (++tries > 12000) return false;
    const t = queue[i];
    for (const cand of options.get(t.id)) {
      if (!allowCrossings && done.some((p) => intersects(cand.bands, p.bands))) continue;
      done.push(cand);
      t.leader = cand.path;
      if (select(i + 1)) return true;
      done.pop();
    }
    return false;
  }
  ok(select(0), '지시선 사이에 필요한 공간이 부족해. 주석을 별개 도면으로 나눠 줘.');
}
// Chronology is explicit, independent of spatial order. Non-neighbor arrows
// use tracks above the rail so they never pass through a badge or caption.
function rail(slots, order, y) {
  if (!order) return { badges: [], arrows: [] };
  const R = theme.radius,
    by = new Map(slots.map((t, i) => [t.id, { t, i }]));
  const badges = order.map((id, k) => ({ id, n: k + 1, x: by.get(id).t.x, y, r: R }));
  const arrows = [],
    tracks = [];
  const spans = badges
    .slice(1)
    .map((b, i) => ({ k: i + 1, span: Math.abs(b.x - badges[i].x) }))
    .sort((a, b) => a.span - b.span);
  const port = (badge, other, idx) => {
    const left = badges[idx - 1],
      right = badges[idx + 1];
    if (
      !left ||
      !right ||
      Math.abs(by.get(left.id).i - by.get(badge.id).i) === 1 ||
      Math.abs(by.get(right.id).i - by.get(badge.id).i) === 1
    )
      return badge.x;
    return badge.x + (other.x === Math.min(left.x, right.x) ? -8 : 8);
  };
  for (const { k } of spans) {
    const a = badges[k - 1],
      b = badges[k],
      s = Math.sign(b.x - a.x),
      direct = Math.abs(by.get(a.id).i - by.get(b.id).i) === 1;
    let path;
    if (direct)
      path = [
        [a.x + s * (R + 9), y],
        [b.x - s * (R + 9), y],
      ];
    else {
      const span = [Math.min(a.x, b.x) - 15, Math.max(a.x, b.x) + 15];
      let lane = tracks.findIndex((used) => used.every((r) => r[1] < span[0] || span[1] < r[0]));
      if (lane === -1) {
        lane = tracks.length;
        tracks.push([]);
      }
      tracks[lane].push(span);
      const yy = y - R - 32 - lane * 16;
      const x1 = port(a, b, k - 1),
        x2 = port(b, a, k);
      path = [
        [x1, y - R - 5],
        [x1, yy],
        [x2, yy],
        [x2, y - R - 5],
      ];
    }
    arrows[k - 1] = { from: a.id, to: b.id, path };
  }
  return { badges, arrows };
}

const badgeRadius = 14;
const legendBadgeRadius = 12.5;
function badgeLayout(scene, spec, assets, measure) {
  const annotations = new Map(spec.annotations.map((a) => [a.id, a]));
  const ordered = spec.order.map((id, index) => ({ ...annotations.get(id), n: index + 1 }));
  const assetById = new Map(assets.map((a) => [a.id, a]));
  const sourceBounds = union(scene.elements.map(bounds));
  const [left, top, right, bottom] = sourceBounds;
  const obstacles = [];
  for (const e of scene.elements) {
    if (e.id.startsWith('free-group-')) continue;
    if (e.points) continue;
    if (!['rectangle', 'text', 'ellipse', 'diamond'].includes(e.type)) continue;
    obstacles.push({ id: e.id, rect: bounds(e) });
  }
  const placed = [];
  function candidates(a) {
    const { x, y, width: w, height: h } = a;
    const points = [];
    const add = (cx, cy) => points.push([r2(cx), r2(cy)]);
    for (let k = 0; k * (2 * badgeRadius + 3) <= w - 8; k++) add(x + 4 + k * (2 * badgeRadius + 3), y + 4);
    for (let k = 1; k * (2 * badgeRadius + 3) <= h - 8; k++) add(x + 4, y + 4 + k * (2 * badgeRadius + 3));
    add(x + w - 4, y + 4);
    add(x + 4, y + h - 4);
    add(x + w - 4, y + h - 4);
    for (const off of [10, 22, 34, 48]) {
      add(x + w / 2, y - off);
      add(x - off, y + h / 2);
      add(x + w + off, y + h / 2);
      add(x + w / 2, y + h + off);
    }
    for (const [dx, dy] of [[-10, -10], [w + 10, -10], [-10, h + 10], [w + 10, h + 10], [-24, 4], [4, -24]]) add(x + dx, y + dy);
    return points;
  }
  const rectAt = ([x, y], r) => [x - r - 2, y - r - 2, x + r + 2, y + r + 2];
  const badges = [];
  for (const a of ordered) {
    const asset = assetById.get(a.anchor);
    const own = scene.elements.filter((e) => !e.points && (e.id === asset.id || e.containerId === asset.id));
    const ownIds = new Set(own.map((e) => e.id));
    const ownRect = bounds(own.find((e) => e.id === asset.id));
    const localObstacles = obstacles.filter((o) => !ownIds.has(o.id) && !(o.rect[0] >= ownRect[0] && o.rect[1] >= ownRect[1] && o.rect[2] <= ownRect[2] && o.rect[3] <= ownRect[3]));
    const blocked = (rect) => placed.some((q) => overlap(rect, q)) || localObstacles.some((o) => overlap(rect, o.rect));
    const options = candidates(asset);
    let chosen = null;
    for (const point of options) if (!blocked(rectAt(point, badgeRadius))) { chosen = point; break; }
    if (!chosen) {
      const score = (point) => {
        const r = rectAt(point, badgeRadius);
        return [...placed, ...localObstacles.map((o) => o.rect)].reduce((sum, q) => {
          const w = Math.max(0, Math.min(r[2], q[2]) - Math.max(r[0], q[0]));
          const h = Math.max(0, Math.min(r[3], q[3]) - Math.max(r[1], q[1]));
          return sum + w * h;
        }, 0);
      };
      chosen = options.slice().sort((p, q) => score(p) - score(q) || options.indexOf(p) - options.indexOf(q))[0];
    }
    placed.push(rectAt(chosen, badgeRadius));
    badges.push({ id: a.id, n: a.n, anchor: a.anchor, x: chosen[0], y: chosen[1], r: badgeRadius, fontSize: 17 });
  }
  const sourceWidth = right - left;
  const textOffset = 44;
  const legendGap = 16;
  const columnGap = 28;
  function legendCandidate(kind) {
    const side = kind === 'side';
    const columns = kind === 'below-2' ? 2 : 1;
    const available = Math.max(440, sourceWidth);
    const legendWidth = side
      ? Math.min(760, Math.max(520, sourceWidth * 0.62))
      : kind === 'below-2'
        ? Math.min(1500, available)
        : Math.max(440, Math.min(760, sourceWidth));
    const columnWidth = (legendWidth - columnGap * (columns - 1)) / columns;
    const textMax = columnWidth - textOffset;
    const legendLeft = side ? right + 32 : left;
    const legendTop = side ? top : Math.ceil(bottom) + 30;
    const items = ordered.map((a) => {
      const heading = wrap(a.heading, theme.heading - 1.5, textMax, measure);
      const detail = wrap(a.detail || '', theme.detail - 0.5, textMax, measure);
      return { a, heading, detail, height: blockHeight(heading) + (detail.length ? theme.subGap + blockHeight(detail) : 0) };
    });
    const labels = [];
    const legendBadges = [];
    let cursorY = legendTop;
    for (let rowStart = 0; rowStart < items.length; rowStart += columns) {
      const row = items.slice(rowStart, rowStart + columns);
      const rowHeight = Math.max(...row.map((item) => item.height));
      for (const [column, item] of row.entries()) {
        const x = legendLeft + column * (columnWidth + columnGap);
        const { a, heading, detail } = item;
        legendBadges.push({ id: a.id, n: a.n, x: x + 15, y: cursorY + heading[0].height / 2, r: legendBadgeRadius, fontSize: 15 });
        for (const [part, lines] of [['heading', heading], ['detail', detail]]) {
          let v = part === 'heading' ? cursorY : cursorY + blockHeight(heading) + theme.subGap;
          for (const [index, line] of lines.entries()) {
            labels.push({ ...line, id: a.id, anchor: a.anchor, part, index, x: x + textOffset + line.width / 2, y: v + line.height / 2 });
            v += line.height + theme.leading;
          }
        }
      }
      cursorY += rowHeight + legendGap;
    }
    const legendBounds = [legendLeft, legendTop, legendLeft + legendWidth, cursorY - legendGap];
    const rectangles = labels.map((t) => [t.x - t.width / 2, t.y - t.height / 2, t.x + t.width / 2, t.y + t.height / 2]);
    const box = union([
      sourceBounds,
      legendBounds,
      ...rectangles,
      ...badges.map(({ x, y, r }) => [x - r, y - r, x + r, y + r]),
      ...legendBadges.map(({ x, y, r }) => [x - r, y - r, x + r, y + r]),
    ]);
    const width = box[2] - box[0], height = box[3] - box[1];
    // Two units of width have the same display cost as one unit of height
    // on a landscape figure. Minimize the larger normalized side so the
    // diagram fills the available frame instead of shrinking on a height cap.
    const score = Math.max(width / 2, height);
    return { kind, labels, legendBadges, legendBounds, rectangles, score, area: width * height };
  }
  // A wide diagram should stay wide when its numbered explanation is added.
  // Prefer the arrangement with the largest readable scale, then the smaller one.
  const candidate = ['below-1', 'below-2', 'side']
    .map((kind) => legendCandidate(kind))
    .sort((a, b) => a.score - b.score || a.area - b.area)[0];
  const { labels, legendBadges, legendBounds, rectangles } = candidate;
  for (const [i, r] of rectangles.entries()) ok(!rectangles.slice(i + 1).some((b) => overlap(r, b)), '주석 텍스트가 겹쳐.');
  const view = frame([
    sourceBounds,
    ...rectangles,
    ...badges.map(({ x, y, r }) => [x - r, y - r, x + r, y + r]),
    ...legendBadges.map(({ x, y, r }) => [x - r, y - r, x + r, y + r]),
    legendBounds,
  ]);
  const links = scene.elements.filter((e) => e.type === 'arrow').map((e) => ({ id: e.id, from: e.startBinding?.elementId, to: e.endBinding?.elementId, path: abs(e), head: e.endArrowhead }));
  const boundaries = scene.elements.filter((e) => e.id.startsWith('line-') && e.type === 'line').map((e) => ({ id: e.id, path: abs(e) }));
  return { schema: layerTag, style: 'badges', view, assets, links, boundaries, annotations: ordered.map((a) => ({ id: a.id, anchor: a.anchor, pin: [0, 0], x: 0, width: 0, directed: false })), labels, order: { badges, arrows: [], legendBadges } };
}

export function createLayout(scene, spec, measure, options = {}) {
  const assets = getAssets(scene.elements);
  validateSpec(spec, assets);
  if ((spec.presentation?.kind ?? 'cards') === 'badges') return badgeLayout(scene, spec, assets, measure);
  const sourceBounds = union(scene.elements.map(bounds)),
    [left, top, right] = sourceBounds;
  const groups = new Map(assets.map((a) => [a.id, []]));
  const ord = spec.order ?? spec.annotations.map((t) => t.id),
    byId = new Map(spec.annotations.map((t) => [t.id, t]));
  for (const id of ord) {
    const item = byId.get(id);
    groups.get(item.anchor).push(item);
  }
  const slots = [],
    directed = new Set(spec.presentation?.directionalLeaders ?? []);
  for (const a of assets) {
    const list = groups.get(a.id),
      m = list.length;
    if (!m) continue;
    const space = m === 1 ? 0 : Math.min(3 * theme.wireGap, (a.width * 0.68) / (m - 1));
    ok(m === 1 || space >= 9, '한 자산에 표시할 수 있는 점의 간격이 부족해: ' + a.id);
    list.forEach((n, i) => {
      const pin = [r2(center(a) + (i - (m - 1) / 2) * space), r2(a.y + (a.icon ? 3 : -7))];
      const heading = wrap(n.heading, theme.heading, 218, measure),
        detail = wrap(n.detail || '', theme.detail, 212, measure);
      const w = Math.max(98, ...heading.concat(detail).map((r) => r.width + 4));
      slots.push({
        id: n.id,
        anchor: n.anchor,
        pin,
        heading,
        detail,
        w,
        target: pin[0],
        weight: 1 / m,
        directed: directed.has(n.id),
      });
    });
  }
  const height = (t) => blockHeight(t.heading) + (t.detail.length ? theme.subGap + blockHeight(t.detail) : 0);
  const placeChronological = () => {
    const orderIndex = new Map(spec.order.map((id, i) => [id, i]));
    slots.sort((a, b) => orderIndex.get(a.id) - orderIndex.get(b.id));
    const total = slots.reduce((sum, t) => sum + t.w, 0) + theme.gap * (slots.length - 1);
    let cursor = left + (right - left - total) / 2;
    for (const t of slots) {
      t.x = r2(cursor + t.w / 2);
      cursor += t.w + theme.gap;
    }
  };
  const placeAnchored = () => {
    slots.sort((a, b) => a.pin[0] - b.pin[0] || a.pin[1] - b.pin[1]);
    const xs = pack(slots, left, right);
    for (const [i, t] of slots.entries()) t.x = xs[i];
  };
  const chronological = spec.presentation?.layout === 'chronological' && spec.order?.length;
  if (chronological) placeChronological();
  else placeAnchored();
  for (const t of slots) {
    t.guideY = Math.floor(top) - 17 - (Math.max(3, slots.length + 1) - 1) * theme.wireGap - 14;
  }
  try {
    route(slots, makeObstacles(scene.elements, assets), Math.floor(top), options.free === true, chronological);
  } catch (error) {
    if (!chronological) throw error;
    for (const t of slots) delete t.leader;
    placeAnchored();
    route(slots, makeObstacles(scene.elements, assets), Math.floor(top), options.free === true);
  }
  const guideY = Math.min(Math.floor(top) - 17, ...slots.map((t) => t.leader[1][1])) - 14;
  const headY = guideY - 11 - Math.max(...slots.map(height));
  const labels = [];
  for (const t of slots) {
    const detailY = headY + blockHeight(t.heading) + theme.subGap;
    t.leader[0][1] = headY + height(t) + 11;
    for (const [part, lines, y] of [
      ['heading', t.heading, headY],
      ['detail', t.detail, detailY],
    ]) {
      let v = y;
      for (const [j, line] of lines.entries()) {
        labels.push({ ...line, id: t.id, anchor: t.anchor, part, index: j, x: t.x, y: v + line.height / 2 });
        v += line.height + theme.leading;
      }
    }
  }
  const order = rail(slots, spec.order, headY - theme.radius - 11);
  const rectangles = labels.map((t) => [
    t.x - t.width / 2,
    t.y - t.height / 2,
    t.x + t.width / 2,
    t.y + t.height / 2,
  ]);
  for (const [i, r] of rectangles.entries())
    ok(!rectangles.slice(i + 1).some((b) => overlap(r, b)), '주석 텍스트가 겹쳐.');
  for (const t of slots) ok(!intersects(band(t.leader), rectangles), '지시선과 글자가 겹쳐: ' + t.id);
  const view = frame([
    sourceBounds,
    ...rectangles,
    ...slots.flatMap((t) => band(t.leader, 4)),
    ...order.badges.map(({ x, y, r }) => [x - r, y - r, x + r, y + r]),
    ...order.arrows.flatMap((a) => band(a.path, 6)),
  ]);
  const annotations = slots.map(({ id, anchor, pin, x, w, leader, directed }) => ({
    id,
    anchor,
    pin,
    x,
    width: w,
    leader,
    directed,
  }));
  const links = scene.elements
    .filter((e) => e.type === 'arrow')
    .map((e) => ({
      id: e.id,
      from: e.startBinding?.elementId,
      to: e.endBinding?.elementId,
      path: abs(e),
      head: e.endArrowhead,
    }));
  const boundaries = scene.elements
    .filter((e) => e.id.startsWith('line-') && e.type === 'line')
    .map((e) => ({ id: e.id, path: abs(e) }));
  const model = { schema: layerTag, view, assets, links, boundaries, annotations, labels, order };
  return model;
}
