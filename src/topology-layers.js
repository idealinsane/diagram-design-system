import { convertToExcalidrawElements as convert, exportToSvg } from '@excalidraw/excalidraw';
import { createLayout, theme, layerTag } from './topology-layer-layout.mjs';
import { check } from './data-source.mjs';
import { addLabelBackings } from './native-labels.mjs';
import { ink, gray, secondary, paper } from './topology-symbols.mjs';
const native = (items) => convert(items, { regenerateIds: false });
const common = {
  fillStyle: 'solid',
  strokeColor: ink,
  strokeWidth: 1.4,
  roughness: 0,
  roundness: null,
  backgroundColor: 'transparent',
};
const role = (layer, values) => ({ generator: layerTag, layer, ...values });
const run = (id, text, fontSize, color) => ({
  ...common,
  id,
  type: 'text',
  x: 0,
  y: 0,
  text,
  fontSize,
  fontFamily: 6,
  textAlign: 'center',
  strokeColor: color,
});
const measured = new Map();
let ctx;
export function measure(value, size) {
  const key = JSON.stringify([value, size]);
  if (measured.has(key)) return measured.get(key);
  ctx ??= document.createElement('canvas').getContext('2d');
  ctx.font = size + 'px Nunito';
  const [e] = native([run('probe', value, size, ink)]);
  const result = { width: Math.max(e.width, ctx.measureText(value).width), height: e.height };
  if (measured.size > 3200) measured.clear();
  measured.set(key, result);
  return result;
}
function primitives(scene, model, emphasis) {
  const heading = (id) => (id === emphasis?.heading ? (emphasis.color ?? '#9d0924') : ink);
  const stroke = (id, points, kind) => {
    const [x, y] = points[0],
      order = kind === 'order',
      arrow = order || kind === 'directed';
    return {
      ...common,
      id,
      x,
      y,
      type: arrow ? 'arrow' : 'line',
      points: points.map(([a, b]) => [a - x, b - y]),
      strokeColor: order ? gray : arrow ? '#606060' : '#808080',
      strokeWidth: order ? 1.95 : arrow ? 1.65 : 1.35,
      ...(arrow ? { endArrowhead: order ? 'triangle' : 'arrow', startArrowhead: null, elbowed: false } : {}),
    };
  };
  const circle = (id, x, y, r, badge = false) => ({
    ...common,
    id,
    type: 'ellipse',
    x: x - r,
    y: y - r,
    width: 2 * r,
    height: 2 * r,
    strokeWidth: badge ? 1.6 : 0.85,
    strokeColor: gray,
    backgroundColor: badge ? '#ffffff' : gray,
  });
  const skeletons = [],
    data = new Map(),
    centers = new Map();
  function add(e, groupIds, meta, c) {
    if (c) centers.set(e.id, c);
    data.set(e.id, meta);
    skeletons.push({ ...e, groupIds });
  }
  for (const t of model.annotations) {
    const id = 'annotation-' + t.id,
      g = [id, 'technical-annotations'],
      meta = role('annotations', { annotationId: t.id, anchorId: t.anchor });
    if (model.style !== 'badges') {
      const directional = t.directed;
      add(stroke(id + '-line', t.leader, directional ? 'directed' : 'label'), g, meta);
      if (!directional) add(circle(id + '-pin', ...t.pin, 3.2), g, meta);
    }
    for (const l of model.labels.filter((v) => v.id === t.id))
      add(
        run(`${id}-${l.part}-${l.index}`, l.text, l.size, l.part === 'heading' ? heading(t.id) : secondary),
        g,
        meta,
        [l.x, l.y]
      );
  }
  for (const [i, a] of model.order.arrows.entries())
    add(
      stroke('order-edge-' + i, a.path, 'order'),
      ['event-order'],
      role('order', { from: a.from, to: a.to, relation: 'precedes' })
    );
  for (const b of model.order.badges) {
    const id = 'ordinal-' + b.id,
      g = [id, 'event-order'],
      meta = role('order', { annotationId: b.id, ordinal: b.n });
    add(circle(id + '-circle', b.x, b.y, b.r, true), g, meta);
    add(run(id + '-text', String(b.n), b.fontSize ?? (b.n < 10 ? theme.badge : 17), ink), g, meta, [b.x, b.y + 0.4]);
  }
  for (const b of model.order.legendBadges ?? []) {
    const id = 'legend-ordinal-' + b.id,
      g = [id, 'event-order'],
      meta = role('order', { annotationId: b.id, ordinal: b.n });
    add(circle(id + '-circle', b.x, b.y, b.r, true), g, meta);
    add(run(id + '-text', String(b.n), b.fontSize ?? 15, ink), g, meta, [b.x, b.y + 0.4]);
  }
  const generated = native(skeletons),
    ids = new Set(scene.elements.map((e) => e.id)),
    prefix = scene.elements.at(-1)?.index || 'az';
  const byId = new Map(skeletons.map((s) => [s.id, s]));
  for (const [i, e] of generated.entries()) {
    if (ids.has(e.id) || !data.has(e.id)) throw Error('렌더링 ID 충돌: ' + e.id);
    ids.add(e.id);
    e.customData = data.get(e.id);
    e.index = prefix + 'V' + String(i).padStart(4, '0') + 'V';
    const wanted = byId.get(e.id);
    check(
      e.type === wanted.type && !e.startBinding && !e.endBinding,
      'Layer element changed type or acquired a topology binding: ' + e.id
    );
    if (e.type === 'arrow')
      check(e.endArrowhead === wanted.endArrowhead && !e.startArrowhead, 'Lost direction: ' + e.id);
    // Leaders are not bound diagram edges; their coordinates are the fixed model pins.
    if (e.type === 'arrow' && e.customData.layer === 'annotations') {
      const route = model.annotations.find((a) => a.id === e.customData.annotationId).leader;
      if (route) e.points = route.map(([x, y]) => [x - e.x, y - e.y]);
    }
    if (e.points) {
      for (const [axis, k] of ['width', 'height'].entries()) {
        const v = e.points.map((p) => p[axis]);
        e[k] = Math.max(...v) - Math.min(...v);
      }
    }
    if (e.type === 'text') {
      const [x, y] = centers.get(e.id);
      e.x = x - e.width / 2;
      e.y = y - e.height / 2;
      if (e.text !== wanted.text) throw Error('글자 변환 오류: ' + e.id);
    }
    const { left, top, width, height } = model.view;
    const pts = e.points
      ? e.points.map(([u, v]) => [e.x + u, e.y + v])
      : [
          [e.x, e.y],
          [e.x + e.width, e.y + e.height],
        ];
    if (pts.some(([x, y]) => x < left || y < top || x > left + width || y > top + height))
      throw Error('그림 밖 요소: ' + e.id);
  }
  return generated;
}

// Export native elements, never a hand-written replacement SVG. Only the SVG
// gets a transparent measuring frame, so every layer has the SAME viewBox.
async function exportScene(elements, view, background, labelFontSize = 17, labelPad = 1) {
  const options = {
    elements: structuredClone(elements),
    files: {},
    appState: { viewBackgroundColor: paper, exportBackground: background },
    skipInliningFonts: true,
    exportPadding: 24,
  };
  if (view) {
    const { left, top, width, height } = view;
    const [frame] = native([
      {
        ...common,
        id: 'view-frame-only',
        x: left,
        y: top,
        width,
        height,
        type: 'rectangle',
        strokeColor: 'transparent',
        strokeWidth: 0,
        opacity: 0,
      },
    ]);
    frame.index = 'Zz';
    frame.seed = 11;
    options.elements.unshift(frame);
    options.exportPadding = 0;
  }
  const svg = await exportToSvg(options);
  const vb = svg.viewBox.baseVal;
  if (view)
    check(
      vb.x === 0 && vb.y === 0 && vb.width === view.width && vb.height === view.height,
      'Layer viewBox mismatch'
    );
  document.getElementById('diagram').replaceChildren(svg);
  const arrowIds = new Set(elements.filter((e) => e.type === 'arrow').map((e) => e.id));
  const labels = elements.filter((t) => t.type === 'text' && arrowIds.has(t.containerId));
  check(addLabelBackings(svg, labels, labelFontSize, labelPad) === labels.length, 'Export link label mismatch');
  return svg.outerHTML;
}

// RoughJS still samples curve control points at roughness zero. Stable seeds
// make repeat exports and the independently rendered layers share their paths.
function setSeeds(elements, offset) {
  for (const [i, el] of elements.entries()) el.seed = offset + i;
}
export async function exportTopology(elements, spec, { separate = false, labelFontSize = 17, labelPad = 1, free = false } = {}) {
  setSeeds(elements, 11000);
  const base = {
    type: 'excalidraw',
    version: 2,
    source: 'https://excalidraw.com',
    elements,
    appState: { viewBackgroundColor: paper },
    files: {},
  };
  // No annotation spec: retain the ordinary standalone topology geometry.
  if (spec === undefined) {
    check(!separate, '--layers requires a topology config with layers.annotations');
    return { scene: JSON.stringify(base, null, 2), svg: await exportScene(elements, null, true, labelFontSize, labelPad) };
  }
  const model = createLayout(base, spec, measure, { free });
  const additions = primitives(base, model, spec.emphasis);
  setSeeds(additions, 61000);
  const combined = { ...base, elements: [...elements, ...additions] };
  const layers = {};
  if (separate) {
    layers.topology = await exportScene(elements, model.view, false, labelFontSize, labelPad);
    for (const name of ['annotations', 'order']) {
      const items = additions.filter((e) => e.customData.layer === name);
      if (items.length) layers[name] = await exportScene(items, model.view, false, labelFontSize, labelPad);
    }
  }
  const svg = await exportScene(combined.elements, model.view, true, labelFontSize, labelPad);
  return { scene: JSON.stringify(combined, null, 2), svg, layers, model };
}
