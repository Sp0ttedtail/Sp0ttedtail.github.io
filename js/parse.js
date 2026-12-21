// Parses wiki templates:  {{Time Trial ...}}, {{Challenge ...}} (and {{Time Trial/Weekly ...}}).
// Used by the build script (whole wiki page) and, as a fallback, for single-level .txt files.

const ORDER = ['title', 'difficulty', 'desc', 'bronze', 'silver', 'gold', 'platinum'];

// Turns wiki markup into plain text. <br> becomes a line break (\n).
export function cleanWiki(s = '') {
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\{\{\s*Icon\s*\|\s*Rank Star[^}]*\}\}/gi, 'rank stars')
    .replace(/\{\{\s*Icon\s*\|\s*([^|}]+)[^}]*\}\}/gi, (_, n) => n.trim().toLowerCase())
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1') // [[Page|label]] -> label
    .replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1') // [https://x label] -> label
    .replace(/\[https?:\/\/\S+\]/g, '')
    .replace(/'{2,3}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\b1 rank stars\b/g, '1 rank star')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

const tidy = (t) => t.replace(/^\uFEFF/, '').replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '');

// Finds the next template at or after `from`. Braces are counted, so nested
// templates like {{Icon|Rank Star}} don't end it early.
function findTemplate(t, from = 0) {
  const re = /\{\{\s*(Time Trial\/Weekly|Time Trial|Challenge)\b/gi;
  re.lastIndex = from;
  const m = re.exec(t);
  if (!m) return null;
  const start = m.index + m[0].length;
  let depth = 1;
  let i = start;
  let end = t.length;
  let body = null;
  while (i < t.length) {
    if (t.startsWith('{{', i)) { depth++; i += 2; }
    else if (t.startsWith('}}', i)) {
      depth--;
      if (depth === 0) { body = t.slice(start, i); end = i + 2; break; }
      i += 2;
    } else i++;
  }
  if (body === null) body = t.slice(start); // unterminated: be forgiving
  const name = m[1].toLowerCase();
  const kind = name === 'challenge' ? 'challenge' : name.endsWith('weekly') ? 'weekly' : 'trial';
  return { kind, body, start: m.index, end };
}

// "Downtown" or "Other > Removed": the headings above position `idx`
function sectionAt(t, idx) {
  let h2 = '';
  let h3 = '';
  for (const m of t.slice(0, idx).matchAll(/^(={2,3})[ \t]*(.*?)[ \t]*\1[ \t]*$/gm)) {
    const text = cleanWiki(m[2]);
    if (m[1].length === 2) { h2 = text; h3 = ''; } else h3 = text;
  }
  return h3 ? `${h2} > ${h3}` : h2;
}

const keyOf = (k) => k.trim().toLowerCase().replace(/\s+/g, '_');

function fieldsFromBody(body) {
  const raw = {};
  let last = null;
  for (const line of body.split('\n')) {
    // "|key = value"  or the wiki's stray "|Rank Required: '''3'''" lines
    const eq = line.match(/^\s*\|\s*([^=|:\n]+?)\s*=\s*(.*)$/);
    const colon = line.match(/^\s*\|\s*([A-Za-z ]+?)\s*:\s*(.*)$/);
    const m = eq || colon;
    if (m) {
      last = keyOf(m[1]);
      raw[last] = m[2].trim();
    } else if (last && line.trim() && !/^\s*\|/.test(line)) {
      raw[last] += '\n' + line.trim(); // value continued on the next line
    }
  }
  return raw;
}

function buildInfo(kind, raw) {
  let image = (raw.image || '').trim();
  let image2 = (raw.image2 || '').trim();
  // some wiki entries have the two pictures the wrong way round
  if (/map angle/i.test(image) && image2 && !/map angle/i.test(image2)) [image, image2] = [image2, image];
  return {
    kind,
    title: cleanWiki(raw.title || ''),
    difficulty: cleanWiki(raw.difficulty || ''),
    type: cleanWiki(raw.type || ''),
    desc: cleanWiki(raw.desc || raw.description || ''),
    times: {
      bronze: raw.bronze || '',
      silver: raw.silver || '',
      gold: raw.gold || '',
      platinum: raw.platinum || '',
    },
    // challenge fields
    checkpoints: cleanWiki(raw.checkpoints || ''),
    timeLimit: (raw.time || '').trim(),
    reward: cleanWiki(raw.reward || ''),
    requires: cleanWiki(raw.requires || ''),
    rankRequired: cleanWiki(raw.rank_required || ''),
    rankCap: cleanWiki(raw.rank_cap || ''),
    restriction: cleanWiki(raw.restriction || ''),
    image,
    image2,
  };
}

// Every template on a whole wiki page, each with the heading it sits under.
export function parseAll(text) {
  const t = tidy(text);
  const out = [];
  let pos = 0;
  for (let f = findTemplate(t, pos); f; f = findTemplate(t, pos)) {
    out.push({ ...buildInfo(f.kind, fieldsFromBody(f.body)), section: sectionAt(t, f.start) });
    pos = f.end;
  }
  return out;
}

// One level's info from a single .txt (a template, or 7 plain lines).
export function parseInfo(text) {
  const t = tidy(text);
  const f = findTemplate(t);
  if (f) return buildInfo(f.kind, fieldsFromBody(f.body));
  const raw = {};
  const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
  const label = /^(title|difficulty|desc|description|bronze|silver|gold|platinum)( time)?\s*[:=]\s*/i;
  ORDER.forEach((key, i) => {
    if (lines[i] !== undefined) raw[key] = lines[i].replace(label, '');
  });
  return buildInfo('trial', raw);
}

// "70.000" -> "1:10.000", "20.000" -> "20.000s". Anything else is shown as typed.
export function formatTime(value) {
  const v = String(value ?? '').trim();
  if (!v) return '–';
  if (!/^\d+(\.\d+)?$/.test(v)) return v;
  const n = parseFloat(v);
  if (n < 60) return `${n.toFixed(3)}s`;
  const m = Math.floor(n / 60);
  const s = (n - m * 60).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
}
