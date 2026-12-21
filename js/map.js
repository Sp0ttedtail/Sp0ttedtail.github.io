// The map page: every listed trial on a pan-and-zoom picture of the city.
// Positions come from map/trials.json; everything else comes from levels.json.
import { formatTime } from './parse.js';
import { renderVideo } from './video.js';

const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

let request;
const load = () =>
  (request ??= fetch('map/trials.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((map) => {
      if (!map) return null;
      // every entry becomes a name and a path: start, any checkpoints, finish
      const entries = [...map.trials.map((t) => ({ name: t.name, points: [t.start, t.finish] })), ...(map.challenges ?? [])];
      return { ...map, entries };
    })
    .catch(() => null));

export const mapSlugs = async () => new Set((await load())?.entries.map((t) => slugOf(t.name)) ?? []);

const isExtra = (cat) => cat.id === 'challenges' || cat.id === 'advancements';

// Matches each map entry to its level page.
function join(map, data) {
  const levels = new Map(data.categories.flatMap((c) => c.levels.map((l) => [l.slug, { ...l, cat: c }])));
  return map.entries.flatMap((e) => {
    const level = levels.get(slugOf(e.name));
    if (!level) return [];
    const kind = isExtra(level.cat) ? level.cat.id : 'trials';
    return [{ ...e, level, kind, diff: level.info?.difficulty || 'Unknown' }];
  });
}

// circle = time trial, diamond = challenge, triangle = advancement
function shape(kind, [cx, cy], r, cls = '') {
  if (kind === 'trials') return `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${r}"/>`;
  const k = r * 1.35;
  const pts = kind === 'challenges'
    ? [[cx, cy - k], [cx + k, cy], [cx, cy + k], [cx - k, cy]]
    : [[cx, cy - k], [cx + k, cy + k * 0.75], [cx - k, cy + k * 0.75]];
  return `<polygon class="${cls}" points="${pts.join(' ')}"/>`;
}

const layers = (map) => `
  <image href="map/city.webp" width="${map.width}" height="${map.height}"/>
  <image class="map-districts" href="map/districts.webp" width="${map.width}" height="${map.height}" preserveAspectRatio="none"/>`;

const shapeIcon = (kind) => `<svg viewBox="0 0 16 16" aria-hidden="true">${shape(kind, [8, 8], 5)}</svg>`;
const OUTDATED = 'The background map is outdated, so some buildings and streets may differ in game.';

// The small map on a level's page: that trial bright, every other one dimmed.
export async function showMiniMap(box, slug, data) {
  const map = await load();
  const all = map ? join(map, data) : [];
  const t = all.find((e) => e.level.slug === slug);
  if (!t || !box.isConnected) return box.remove();
  // a square window around the whole route, with room to get your bearings
  const xs = t.points.map((p) => p[0]), ys = t.points.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const side = Math.min(span + 800, map.width, map.height);
  const edge = (v, max) => Math.min(Math.max((Math.min(...v) + Math.max(...v)) / 2 - side / 2, 0), max - side);
  const k = side / 600; // keeps markers the same size on screen whatever the zoom
  const finish = t.points.at(-1);
  box.innerHTML = `
    <svg viewBox="${edge(xs, map.width)} ${edge(ys, map.height)} ${side} ${side}" role="img" aria-label="Map with ${t.level.name} highlighted">
      ${layers(map)}
      <g class="mini-others">${all.filter((e) => e !== t).map((e) => shape(e.kind, e.points[0], 9 * k, `diff-${e.diff.toLowerCase()}`)).join('')}</g>
      <polyline class="mini-route" points="${t.points.join(' ')}" style="stroke-width:${3 * k}px;stroke-dasharray:${9 * k}px"/>
      <g class="mini-checks">${t.points.slice(1, -1).map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${6 * k}"/>`).join('')}</g>
      <rect class="mini-finish" x="${finish[0] - 8 * k}" y="${finish[1] - 8 * k}" width="${16 * k}" height="${16 * k}"/>
      <g class="mini-this" style="stroke-width:${3 * k}px">${shape(t.kind, t.points[0], 14 * k, `diff-${t.diff.toLowerCase()}`)}</g>
    </svg>
    <span>Open full map</span>
    <p>${OUTDATED}</p>`;
}

const off = new Set(); // difficulties switched off, kept between visits to the page
const hidden = new Set(); // kinds switched off
let colours = true; // district colours
const KINDS = [['trials', 'Time trials'], ['challenges', 'Challenges'], ['advancements', 'Advancements']];

export async function showMap(view, data, wanted) {
  const map = await load();
  if (!location.hash.startsWith('#/map')) return; // left the page while loading
  if (!map) {
    view.innerHTML = '<h1 class="page-title">Map</h1><p class="empty">Couldn’t load <code>map/trials.json</code>. Rebuild the site and reload.</p>';
    return;
  }

  const trials = join(map, data); // everything on the map, challenges included
  const diffs = ['Basic', 'Moderate', 'Tough', 'Advanced', 'Insane', 'Extreme', 'Unknown'].filter((d) => trials.some((t) => t.diff === d));
  const visible = (t) => !off.has(t.diff) && !hidden.has(t.kind);

  view.innerHTML = `
    <div class="map">
      <svg class="map-stage" aria-label="City map with time trials, challenges and advancements">
        <g class="map-world">${layers(map)}</g>
        <g class="map-route"></g><g class="map-marks"></g>
      </svg>
      <div class="map-filters">
        <div>${KINDS.map(([id, label]) => `<button type="button" class="map-kind" data-kind="${id}" aria-pressed="${!hidden.has(id)}">${shapeIcon(id)}${label}</button>`).join('')}
          <button type="button" class="map-kind" data-colours aria-pressed="${colours}">District colours</button></div>
        <div>${diffs.map((d) => `<button type="button" class="pill diff-${d.toLowerCase()}" data-diff="${d}" aria-pressed="${!off.has(d)}">${d === 'Unknown' ? 'No difficulty' : d}</button>`).join('')}</div>
        <p>${OUTDATED}</p>
      </div>
      <div class="map-zoom">
        <button type="button" aria-label="Zoom in">+</button>
        <button type="button" aria-label="Zoom out">−</button>
        <button type="button" aria-label="Show the whole city">⤢</button>
      </div>
      <div class="map-card" hidden></div>
      <aside class="map-list" aria-label="Trials on the map"></aside>
      <a class="map-credit" href="https://map.themirrorcafe.cc/" target="_blank" rel="noopener">Map from map.themirrorcafe.cc</a>
    </div>`;

  const $ = (s) => view.querySelector(s);
  const svg = $('.map-stage');
  const card = $('.map-card');
  let z = 1, x = 0, y = 0, sel = null;

  const size = () => [svg.clientWidth, svg.clientHeight];
  const TOP = 124; // room for the filter buttons and note
  const fitZ = () => Math.min(size()[0] / map.width, (size()[1] - TOP) / map.height);
  const screen = ([px, py]) => [px * z + x, py * z + y];

  function draw() {
    $('.map-world').setAttribute('transform', `translate(${x} ${y}) scale(${z})`);
    $('.map-world .map-districts').style.display = colours ? '' : 'none';
    const names = z > fitZ() * 1.8;
    $('.map-marks').innerHTML = trials
      .filter(visible)
      .map((t) => {
        const [sx, sy] = screen(t.points[0]);
        return `<g class="map-mark diff-${t.diff.toLowerCase()}${t === sel ? ' on' : ''}" data-slug="${t.level.slug}" tabindex="0" role="button" aria-label="${t.level.name}">
          ${shape(t.kind, [sx, sy], t === sel ? 11 : 8)}${names || t === sel ? `<text x="${sx + 14}" y="${sy + 5}">${t.level.name}</text>` : `<title>${t.level.name}</title>`}</g>`;
      })
      .join('');
    if (!sel) return void ($('.map-route').innerHTML = '');
    const path = sel.points.map(screen);
    const [fx, fy] = path.at(-1);
    $('.map-route').innerHTML = `<polyline points="${path.join(' ')}"/>${path
      .slice(1, -1)
      .map(([cx, cy], i) => `<circle cx="${cx}" cy="${cy}" r="9"/><text x="${cx}" y="${cy + 4}">${i + 1}</text>`)
      .join('')}<rect x="${fx - 7}" y="${fy - 7}" width="14" height="14"/>`;
  }

  function list() {
    const shown = trials.filter(visible);
    const areas = [...new Set(trials.map((t) => t.level.cat.name))];
    $('.map-list').innerHTML = `<h2>On the map (${shown.length})</h2>` + areas
      .map((area) => {
        const rows = shown.filter((t) => t.level.cat.name === area).sort((a, b) => a.level.name.localeCompare(b.level.name));
        return rows.length
          ? `<h3>${area}</h3>${rows.map((t) => `<button type="button" class="diff-${t.diff.toLowerCase()}" data-slug="${t.level.slug}" aria-current="${t === sel}"><i></i>${t.level.name}</button>`).join('')}`
          : '';
      })
      .join('');
  }

  function fit() {
    const [w, h] = size();
    z = fitZ();
    x = (w - map.width * z) / 2;
    y = TOP + (h - TOP - map.height * z) / 2;
    draw();
  }

  function zoom(f, cx = size()[0] / 2, cy = size()[1] / 2) {
    const n = Math.min(3, Math.max(fitZ() * 0.8, z * f));
    x = cx - ((cx - x) * n) / z;
    y = cy - ((cy - y) * n) / z;
    z = n;
    draw();
  }

  function focusOn(t) {
    const [w, h] = size();
    const xs = t.points.map((p) => p[0]), ys = t.points.map((p) => p[1]);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    z = Math.max(fitZ(), Math.min(1.2, w / (right - left + 300), (h * 0.6) / (bottom - top + 200)));
    x = w / 2 - ((left + right) / 2) * z;
    y = h * 0.45 - ((top + bottom) / 2) * z;
  }

  function pick(t) {
    sel = t;
    card.hidden = !t;
    if (t) {
      const { level } = t;
      card.innerHTML = `
        <button type="button" class="map-close" aria-label="Close">×</button>
        <h2>${level.name}</h2>
        <span class="pill diff-${t.diff.toLowerCase()}">${t.diff}</span>
        <p>${t.kind === 'trials'
          ? `Platinum ${formatTime(level.info?.times?.platinum)}, gold ${formatTime(level.info?.times?.gold)}`
          : [`${level.info?.checkpoints || t.points.length - 1} checkpoints`, level.info?.timeLimit ? `time limit ${formatTime(level.info.timeLimit)}` : ''].filter(Boolean).join(', ')}</p>
        ${renderVideo(level.slug, level.name)}
        <a class="btn" href="#/${level.cat.id}/${level.slug}">Open level page</a>`;
      card.querySelector('.map-close').onclick = () => pick(null);
    }
    draw();
    list();
  }

  $('.map-list').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const t = trials.find((o) => o.level.slug === b.dataset.slug);
    focusOn(t);
    pick(t);
  };

  const rel = (e) => {
    const r = svg.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const pointers = new Map();
  let moved = 0, hit = null;
  svg.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), ...rel(e)); }, { passive: false });
  svg.addEventListener('pointerdown', (e) => {
    if (!pointers.size) { moved = 0; hit = e.target.closest('.map-mark')?.dataset.slug; }
    pointers.set(e.pointerId, rel(e));
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', (e) => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    const now = rel(e);
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    pointers.set(e.pointerId, now);
    moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
    if (other) {
      const before = Math.hypot(old[0] - other[0], old[1] - other[1]);
      if (before) zoom(Math.hypot(now[0] - other[0], now[1] - other[1]) / before, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
    } else {
      x += now[0] - old[0];
      y += now[1] - old[1];
      draw();
    }
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    if (!pointers.size && moved < 6 && hit) pick(trials.find((t) => t.level.slug === hit));
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('keydown', (e) => {
    const slug = e.target.closest('.map-mark')?.dataset.slug;
    if (slug && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(trials.find((t) => t.level.slug === slug)); }
  });

  const [zoomIn, zoomOut, whole] = $('.map-zoom').children;
  zoomIn.onclick = () => zoom(1.4);
  zoomOut.onclick = () => zoom(1 / 1.4);
  whole.onclick = () => { pick(null); fit(); };
  $('.map-filters').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('colours' in b.dataset) {
      colours = !colours;
      b.setAttribute('aria-pressed', colours);
    } else {
      const [set, key] = b.dataset.kind ? [hidden, b.dataset.kind] : [off, b.dataset.diff];
      set.has(key) ? set.delete(key) : set.add(key);
      b.setAttribute('aria-pressed', !set.has(key));
    }
    if (sel && !visible(sel)) pick(null);
    else {
      draw();
      list();
    }
  };
  list();

  // fit once the stage has a size, and again whenever it changes
  new ResizeObserver((_, observer) => {
    if (!svg.isConnected) return observer.disconnect(); // left the page
    fit();
    const target = sel || trials.find((t) => t.level.slug === wanted);
    if (target) { focusOn(target); pick(target); }
  }).observe(svg);
}
