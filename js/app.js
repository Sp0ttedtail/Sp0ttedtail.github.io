import { parseInfo, formatTime } from './parse.js';

// Where images named in a .txt (e.g. "image = Crystal.png") are loaded from.
// 1) a copy in /images wins (the GitHub build tries to save them there), 2) otherwise the wiki.
// If the wiki serves files from a different path, change WIKI_FILES.
const WIKI_FILES = 'https://parkourreborn.wiki/Special:FilePath/';

const MEDALS = ['bronze', 'silver', 'gold', 'platinum'];

const $ = (s) => document.querySelector(s);
const view = $('#view');
const nav = $('#nav');
const infoCache = new Map();
let data = null;

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const url = (p) => p.split('/').map(encodeURIComponent).join('/');
const diffClass = (d) => 'diff-' + (d || 'unknown').toLowerCase().replace(/[^a-z]+/g, '');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function getInfo(level) {
  if (!level.txt) return Promise.resolve(null);
  if (!infoCache.has(level.txt)) {
    infoCache.set(
      level.txt,
      fetch(url(level.txt))
        .then((r) => (r.ok ? r.text() : null))
        .then((t) => (t ? parseInfo(t) : null))
        .catch(() => null)
    );
  }
  return infoCache.get(level.txt);
}

/* ---------- routing ---------- */

function parseHash() {
  const [cat, slug] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).toLowerCase().split('/');
  return { cat: cat || '', slug: slug || '' };
}

function route() {
  const { cat, slug } = parseHash();
  const category = data.categories.find((c) => c.id === cat);
  enterRoute();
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
          <summary>${esc(c.name)}<span class="count">${c.levels.length}</span></summary>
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
          (c) => `<a class="tile" href="#/${c.id}">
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
    .map(
      (l) => `<a class="row" href="#/${category.id}/${l.slug}" data-slug="${l.slug}">
        <span class="row-name">${esc(l.name)}</span>
        <span class="pill" hidden></span>
        <span class="row-time" hidden></span>
      </a>`
    )
    .join('');
  category.levels.forEach(async (l) => {
    const info = await getInfo(l);
    const row = rows.querySelector(`[data-slug="${l.slug}"]`);
    if (!info || !row || !rows.isConnected) return;
    const pill = row.querySelector('.pill');
    if (info.difficulty) {
      pill.textContent = info.difficulty;
      pill.className = 'pill ' + diffClass(info.difficulty);
      pill.hidden = false;
    }
    // trials show their platinum time, challenges show their time limit
    const t = row.querySelector('.row-time');
    const value = info.kind === 'challenge' ? info.timeLimit : info.times.platinum;
    if (value) {
      t.textContent = formatTime(value);
      t.className = 'row-time ' + (info.kind === 'challenge' ? 'limit' : 'plat');
      t.hidden = false;
    }
  });
}

function challengeFacts(info) {
  const facts = [];
  if (info.timeLimit) facts.push(['Time limit', formatTime(info.timeLimit)]);
  if (info.checkpoints) facts.push(['Checkpoints', info.checkpoints]);
  if (info.reward) facts.push(['Reward', info.reward]);
  if (info.rankRequired) facts.push(['Rank required', info.rankRequired]);
  if (info.rankCap) facts.push(['Rank cap', info.rankCap]);
  if (info.restriction) facts.push(['Restriction', info.restriction, true]);
  return `<div class="facts">${facts
    .map(
      ([label, value, wide]) => `<div class="fact${wide ? ' wide' : ''}">
        <span class="fact-label">${esc(label)}</span>
        <span class="fact-value">${esc(value)}</span>
      </div>`
    )
    .join('')}</div>`;
}

async function showLevel(category, level) {
  const crumbs = `<p class="crumbs"><a href="#/">Time Trials</a> / <a href="#/${category.id}">${esc(category.name)}</a> / ${esc(level.name)}</p>`;
  view.innerHTML = `${crumbs}<p class="empty">Loading…</p>`;
  const info = await getInfo(level);
  if (!view.querySelector('.empty') || parseHash().slug !== level.slug) return; // navigated away

  const title = info?.title || level.name;
  document.title = `${title} · Time Trials`;

  let body;
  if (!info) {
    body = `<p class="notice">No info file yet. Add <code>${esc(level.name)}.txt</code> to <code>levels/${category.id}/</code> to show its details here.</p>`;
  } else if (info.kind === 'challenge') {
    body = challengeFacts(info);
  } else {
    body = `<div class="medals">${MEDALS.map(
      (m) => `<div class="medal medal-${m}">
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
      ? `<div class="actions"><button class="btn" id="copyBtn" type="button">Copy replay (${Math.max(1, Math.round(level.size / 1024))} KB)</button></div>`
      : `<div class="actions"><button class="btn" type="button" disabled>Replay file is empty</button></div>`;
  }
  const typeBadge = info?.type ? `<span class="pill">${esc(cap(info.type))}</span>` : '';

  view.innerHTML = `${crumbs}
    <article class="level">
      <div class="thumb" id="thumb"><span>${esc(title.charAt(0))}</span></div>
      <div class="head">
        <h1 class="page-title">${esc(title)}</h1>
        <div class="badges">
          ${info?.difficulty ? `<span class="pill ${diffClass(info.difficulty)}">${esc(info.difficulty)}</span>` : ''}${typeBadge}
        </div>
        ${desc}
      </div>
      ${body}
      ${copy}
    </article>`;

  if (info?.image) loadImage($('#thumb'), info.image, title);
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
  setTimeout(() => (btn.textContent = label), 1800);
}

// Tries /images/<name>, then /images/<name_with_underscores>, then the wiki.
// Keeps the placeholder if none load.
function loadImage(box, name, alt) {
  const file = name.trim();
  const us = file.replace(/ /g, '_');
  const sources = [...new Set([`images/${encodeURIComponent(file)}`, `images/${encodeURIComponent(us)}`, WIKI_FILES + encodeURIComponent(us)])];
  const img = new Image();
  img.alt = alt;
  let i = 0;
  img.onload = () => {
    box.textContent = '';
    box.classList.add('has-img');
    box.appendChild(img);
  };
  img.onerror = () => {
    if (++i < sources.length) img.src = sources[i];
  };
  img.src = sources[0];
}

/* ---------- boot ---------- */

async function init() {
  try {
    const r = await fetch('levels.json', { cache: 'no-cache' });
    data = await r.json();
  } catch {
    view.innerHTML = `<h1 class="page-title">Site not built yet</h1>
      <p class="empty">Couldn’t load <code>levels.json</code>. Run <code>node scripts/build.mjs</code> and serve the <code>_site</code> folder.</p>`;
    return;
  }
  renderNav();
  $('#search').addEventListener('input', (e) => renderNav(e.target.value));
  $('#menuBtn').addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  });
  window.addEventListener('hashchange', route);
  route();
}
init();
