import { parseInfo, formatTime } from './parse.js';
import { showMap, showMiniMap, mapSlugs } from './map.js';
import { activateVideos, renderVideo } from './video.js';

// Images named in trial-info.json (e.g. "image = Crystal.png") are loaded from:
//  1) /images, if the build saved a copy there (small, fast, same server), otherwise
//  2) the wiki, as a resized thumbnail (?width=), otherwise
//  3) the wiki's full-size file.
// If the wiki serves files from a different path, change WIKI_FILES.
const WIKI_FILES = 'https://parkourreborn.wiki/Special:FilePath/';
const MAIN_W = 900; // px, for the big picture
const SUB_W = 500; // px, for the small map-view inset

const MEDALS = ['bronze', 'silver', 'gold', 'platinum'];

const $ = (s) => document.querySelector(s);
const view = $('#view');
const nav = $('#nav');
let data = null;
let mapped = new Set(); // slugs that have a spot on the map

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const url = (p) => p.split('/').map(encodeURIComponent).join('/');
const diffClass = (d) => 'diff-' + (d || 'unknown').toLowerCase().replace(/[^a-z]+/g, '');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- routing ---------- */

function parseHash() {
  const [cat, slug] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).toLowerCase().split('/');
  return { cat: cat || '', slug: slug || '' };
}

function route() {
  const { cat, slug } = parseHash();
  const category = data.categories.find((c) => c.id === cat);
  enterRoute();
  document.body.classList.toggle('on-map', cat === 'map');
  if (cat === 'map') {
    document.title = 'Map · Time Trials';
    return showMap(view, data, slug);
  }
  if (category && slug) {
    const level = category.levels.find((l) => l.slug === slug);
    if (level) return showLevel(category, level);
  }
  if (category) return showCategory(category);
  showHome();
}

// Runs once per page change (not on every search keystroke)
function enterRoute() {
  document.title = 'Time Trials';
  document.body.classList.remove('menu-open');
  $('#menuBtn').setAttribute('aria-expanded', 'false');
  window.scrollTo(0, 0);
  markActive();
}

// Highlights the current page in the sidebar and opens its category
function markActive() {
  const { cat, slug } = parseHash();
  nav.querySelectorAll('[aria-current]').forEach((a) => a.removeAttribute('aria-current'));
  document.querySelector('.map-link').toggleAttribute('data-current', cat === 'map');
  const sel = slug ? `a[href="#/${cat}/${slug}"]` : cat ? `a[href="#/${cat}"]` : null;
  if (sel) nav.querySelector(sel)?.setAttribute('aria-current', 'page');
  if (cat) nav.querySelector(`details[data-cat="${cat}"]`)?.setAttribute('open', '');
}

/* ---------- sidebar ---------- */

function renderNav(filter = '') {
  const q = filter.trim().toLowerCase();
  const { cat } = parseHash();
  nav.innerHTML =
    data.categories
      .map((c) => {
        const levels = c.levels.filter((l) => !q || l.name.toLowerCase().includes(q));
        if (q && !levels.length) return '';
        const open = q || c.id === cat ? 'open' : '';
        const items = levels.length
          ? levels.map((l) => `<li><a href="#/${c.id}/${l.slug}">${esc(l.name)}</a></li>`).join('')
          : '<li class="empty">No levels yet</li>';
        return `<details data-cat="${c.id}" ${open}>
          <summary><span class="sname">${esc(c.name)}</span><span class="count">${c.levels.length}</span></summary>
          <ul>${q ? '' : `<li><a class="all" href="#/${c.id}">All ${esc(c.name)}</a></li>`}${items}</ul>
        </details>`;
      })
      .join('') || '<p class="empty pad">No levels match.</p>';
  markActive();
}

/* ---------- views ---------- */

function showHome() {
  view.innerHTML = `
    <h1 class="page-title">Time Trials</h1>
    <p class="lede">Pick a category to see every level and its medal times.</p>
    <div class="tiles">
      ${data.categories
        .map(
          (c, i) => `<a class="tile" style="--i:${i}" href="#/${c.id}">
            <span class="tile-name">${esc(c.name)}</span>
            <span class="tile-count">${c.levels.length} ${c.levels.length === 1 ? 'level' : 'levels'}</span>
          </a>`
        )
        .join('')}
    </div>`;
}

function showCategory(category) {
  view.innerHTML = `
    <p class="crumbs"><a href="#/">Time Trials</a> / ${esc(category.name)}</p>
    <h1 class="page-title">${esc(category.name)}</h1>
    ${
      category.levels.length
        ? '<div class="rows" id="rows"></div>'
        : `<p class="empty">Nothing here yet. Add files to <code>levels/${category.id}/</code> and push.</p>`
    }`;
  const rows = $('#rows');
  if (!rows) return;
  rows.innerHTML = category.levels
    .map((l, i) => {
      const info = l.info;
      const pill = info?.difficulty ? `<span class="pill ${diffClass(info.difficulty)}">${esc(info.difficulty)}</span>` : '';
      let right = '';
      if (info?.kind === 'challenge') {
        const v = info.timeLimit ? formatTime(info.timeLimit) : info.checkpoints ? `${info.checkpoints} checkpoints` : '';
        right = v ? `<span class="row-time limit">${esc(v)}</span>` : '';
      } else if (info?.times.platinum) {
        right = `<span class="row-time plat">${esc(formatTime(info.times.platinum))}</span>`;
      }
      return `<a class="row" style="--i:${Math.min(i, 12)}" href="#/${category.id}/${l.slug}">
        <span class="row-name">${esc(l.name)}</span>${pill}${right}
      </a>`;
    })
    .join('');
  // quietly fetch the first pictures so opening a level feels instant
  category.levels.slice(0, 8).forEach((l, i) => {
    if (l.info?.image) setTimeout(() => resolveImage(l.info.image, MAIN_W), 300 + i * 150);
  });
}

function challengeFacts(info) {
  const facts = [];
  if (info.checkpoints) facts.push(['Checkpoints', info.checkpoints]);
  if (info.timeLimit) facts.push(['Time limit', formatTime(info.timeLimit)]);
  if (info.reward) facts.push(['Reward', info.reward]);
  if (info.requires) facts.push(['Requires', info.requires]);
  if (info.rankRequired) facts.push(['Rank required', info.rankRequired]);
  if (info.rankCap) facts.push(['Rank cap', info.rankCap]);
  if (info.restriction) facts.push(['Restriction', info.restriction, true]);
  return `<div class="facts">${facts
    .map(
      ([label, value, wide], i) => `<div class="fact${wide ? ' wide' : ''}" style="--i:${i}">
        <span class="fact-label">${esc(label)}</span>
        <span class="fact-value">${esc(value)}</span>
      </div>`
    )
    .join('')}</div>`;
}

function showLevel(category, level) {
  const info = level.info;
  const crumbs = `<p class="crumbs"><a href="#/">Time Trials</a> / <a href="#/${category.id}">${esc(category.name)}</a> / ${esc(level.name)}</p>`;
  const title = level.name;
  document.title = `${title} · Time Trials`;

  const mini = mapped.has(level.slug)
    ? `<a class="mini-map" id="miniMap" href="#/map/${level.slug}"></a>`
    : '';
  const video = renderVideo(level.slug, title);

  let body;
  if (!info) {
    body = `<p class="notice">No details for this level yet. Add it to <code>trial-info.json</code> and rebuild.</p>`;
  } else if (info.kind === 'challenge') {
    body = challengeFacts(info);
  } else {
    body = `<div class="medals">${MEDALS.map(
      (m, i) => `<div class="medal medal-${m}" style="--i:${i}">
        <span class="disc" aria-hidden="true"></span>
        <span class="medal-name">${cap(m)}</span>
        <span class="medal-time">${esc(formatTime(info.times[m]))}</span>
      </div>`
    ).join('')}</div>`;
  }

  const lines = (info?.desc || '').split('\n').filter(Boolean);
  const desc = lines
    .map((l, i) => `<p class="desc${lines.length > 1 && i === 0 ? ' lead' : ''}">${esc(l)}</p>`)
    .join('');

  let copy = '';
  if (level.json) {
    copy = level.size > 0
      ? `<button class="btn" id="copyBtn" type="button">Copy replay (${Math.max(1, Math.round(level.size / 1024))} KB)</button>`
      : `<button class="btn" type="button" disabled>Replay file is empty</button>`;
  }

  view.innerHTML = `${crumbs}
    <article class="level">
      <div class="pics">
        <div class="thumb${info?.image ? ' loading' : ''}" id="thumb"><span>${esc(title.charAt(0))}</span></div>
        ${info?.image2 ? '<button class="inset" id="inset" type="button" title="Click to swap" hidden><div class="thumb"></div><span class="tag">Map view</span></button>' : ''}
      </div>
      <div class="head">
        <h1 class="page-title">${esc(title)}</h1>
        <div class="badges">
          ${info?.difficulty ? `<span class="pill ${diffClass(info.difficulty)}">${esc(info.difficulty)}</span>` : ''}
        </div>
        ${desc}
      </div>
      ${body}
      ${video ? `<section class="level-video"><h2>Video guide</h2>${video}</section>` : ''}
      ${copy ? `<div class="actions">${copy}</div>` : ''}
      ${mini}
    </article>`;

  if (info) showPictures(info, title);
  if (mini) showMiniMap($('#miniMap'), level.slug, data);
  $('#copyBtn')?.addEventListener('click', (e) => copyReplay(level, e.currentTarget));
  view.focus({ preventScroll: true });
}

// Copies the replay file's text to the clipboard and flashes the button label.
async function copyReplay(level, btn) {
  const label = btn.textContent;
  const text = fetch(url(level.json)).then((r) => {
    if (!r.ok) throw new Error('fetch failed');
    return r.text();
  });
  let ok = false;
  try {
    // ClipboardItem with a promise keeps Safari happy (copy must start inside the click)
    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) }),
      ]);
      ok = true;
    } else {
      await navigator.clipboard.writeText(await text);
      ok = true;
    }
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = await text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch {}
  }
  btn.textContent = ok ? 'Copied' : 'Copy failed';
  if (ok) {
    btn.classList.add('copied');
    btn.addEventListener('animationend', () => btn.classList.remove('copied'), { once: true });
  }
  setTimeout(() => (btn.textContent = label), 1800);
}

/* ---------- pictures ---------- */

let localImages = new Set(); // files the build saved into /images

function imageSources(name, width) {
  const clean = name.trim();
  const us = clean.replace(/ /g, '_');
  const base = us.replace(/\.[^.]+$/, '');
  const local = [`${base}.webp`, us, clean].filter((f) => localImages.has(f)).map((f) => 'images/' + encodeURIComponent(f));
  const wiki = WIKI_FILES + encodeURIComponent(us);
  return [...new Set([...local, `${wiki}?width=${width}`, wiki])];
}

const tryLoad = (src) =>
  new Promise((res) => {
    const i = new Image();
    i.onload = () => res(true);
    i.onerror = () => res(false);
    i.src = src;
  });

// Finds the first source that loads. Cached, so hovering a link warms the picture up
// and the level page then shows it instantly.
const resolved = new Map();
function resolveImage(name, width) {
  const key = `${name}|${width}`;
  if (!resolved.has(key)) {
    resolved.set(
      key,
      (async () => {
        for (const src of imageSources(name, width)) if (await tryLoad(src)) return src;
        return null;
      })()
    );
  }
  return resolved.get(key);
}

function setImg(box, src, alt) {
  const img = new Image();
  img.alt = alt;
  img.decoding = 'async';
  img.src = src; // already in the browser cache from resolveImage
  box.textContent = '';
  box.classList.remove('loading');
  box.classList.add('has-img');
  box.appendChild(img);
}

function showPictures(info, title) {
  const thumb = $('#thumb');
  const inset = $('#inset');
  const mainP = info.image ? resolveImage(info.image, MAIN_W) : Promise.resolve(null);
  const subP = info.image2 ? resolveImage(info.image2, SUB_W) : Promise.resolve(null);

  mainP.then((src) => {
    if (!thumb.isConnected) return;
    thumb.classList.remove('loading');
    if (src) setImg(thumb, src, title);
  });

  Promise.all([mainP, subP]).then(([m, s]) => {
    if (!thumb.isConnected || !s) return;
    if (!m) return setImg(thumb, s, `${title} map view`); // no photo: promote the map view
    setImg(inset.querySelector('.thumb'), s, `${title} map view`);
    inset.hidden = false;
  });

  // click the inset to swap it with the big picture
  inset?.addEventListener('click', () => {
    const big = thumb.querySelector('img');
    const small = inset.querySelector('img');
    const tag = inset.querySelector('.tag');
    if (!big || !small) return;
    thumb.replaceChildren(small);
    inset.querySelector('.thumb').replaceChildren(big);
    tag.textContent = tag.textContent === 'Map view' ? 'Photo' : 'Map view';
  });
}

// Start loading a level's pictures before it is opened (on hover/touch, and when a list opens)
function warm(href) {
  const [cat, slug] = href.replace(/^#\/?/, '').split('/');
  const level = data.categories.find((c) => c.id === cat)?.levels.find((l) => l.slug === slug);
  if (level?.info?.image) resolveImage(level.info.image, MAIN_W);
  if (level?.info?.image2) resolveImage(level.info.image2, SUB_W);
}

/* ---------- boot ---------- */

async function init() {
  try {
    const [r, idx] = await Promise.all([
      fetch('levels.json', { cache: 'no-cache' }),
      fetch('images/index.json').then((x) => (x.ok ? x.json() : [])).catch(() => []),
    ]);
    data = await r.json();
    localImages = new Set(idx);
  } catch {
    view.innerHTML = `<h1 class="page-title">Site not built yet</h1>
      <p class="empty">Couldn’t load <code>levels.json</code>. Run <code>node scripts/build.mjs</code> and serve the <code>_site</code> folder.</p>`;
    return;
  }
  mapped = await mapSlugs();
  renderNav();
  nav.addEventListener('toggle', (e) => {
    const d = e.target;
    if (!d.open) return;
    d.classList.add('pop');
    d.addEventListener('animationend', () => d.classList.remove('pop'), { once: true });
  }, true);
  $('#search').addEventListener('input', (e) => renderNav(e.target.value));
  $('#menuBtn').addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  });
  activateVideos(view);
  document.addEventListener('pointerover', (e) => {
    const a = e.target.closest?.('a[href^="#/"]');
    if (a) warm(a.getAttribute('href'));
  });
  window.addEventListener('hashchange', route);
  route();
}
init();
