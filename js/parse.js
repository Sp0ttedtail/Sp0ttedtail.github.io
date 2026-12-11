// Parses the .txt info files. Supports the wiki templates
//   {{Time Trial |title = ... }}   and   {{Challenge |title = ... }}
// plus a plain 7-line fallback: title, difficulty, desc, bronze, silver, gold, platinum.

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

// Finds the first {{Time Trial ...}} / {{Challenge ...}} and returns its body.
// Braces are counted, so nested templates like {{Icon|Rank Star}} don't end it early.
function extractTemplate(t) {
  const m = t.match(/\{\{\s*(Time Trial|Challenge)\b/i);
  if (!m) return null;
  const start = m.index + m[0].length;
  let depth = 1;
  let i = start;
  while (i < t.length) {
    if (t.startsWith('{{', i)) { depth++; i += 2; }
    else if (t.startsWith('}}', i)) {
      depth--;
      if (depth === 0) return { name: m[1].toLowerCase(), body: t.slice(start, i) };
      i += 2;
    } else i++;
  }
  return { name: m[1].toLowerCase(), body: t.slice(start) }; // unterminated: be forgiving
}

const keyOf = (k) => k.trim().toLowerCase().replace(/\s+/g, '_');

export function parseInfo(text) {
  const t = text.replace(/^\uFEFF/, '').replace(/\r/g, '');
  const raw = {};
  let kind = 'trial';
  const tpl = extractTemplate(t);

  if (tpl) {
    kind = tpl.name === 'challenge' ? 'challenge' : 'trial';
    let last = null;
    for (const line of tpl.body.split('\n')) {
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
  } else {
    const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
    const label = /^(title|difficulty|desc|description|bronze|silver|gold|platinum)( time)?\s*[:=]\s*/i;
    ORDER.forEach((key, i) => {
      if (lines[i] !== undefined) raw[key] = lines[i].replace(label, '');
    });
  }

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
    rankRequired: cleanWiki(raw.rank_required || ''),
    rankCap: cleanWiki(raw.rank_cap || ''),
    restriction: cleanWiki(raw.restriction || ''),
    image: (raw.image || '').trim(),
  };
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
