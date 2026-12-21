const VIDEO_ID = 'X9pFD_0tTeU';

const chapters = [
  ['crystal', 52],
  ['genesis', 90],
  ['glass', 130],
  ['solar', 154],
  ['riser', 174],
  ['vestibule', 275],
  ['cardinal', 317],
  ['celsius', 383],
  ['flow', 426],
  ['martyr', 483],
  ['neon-bold', 528],
  ['sawdust', 610],
  ['ascension', 673],
  ['concrete-canyon', 716],
  ['faith', 815],
  ['thread', 868],
  ['turbine', 917],
  ['depot', 985],
  ['flame', 1050],
  ['ironsing', 1098],
  ['monoxide', 1159],
  ['rust-belt', 1207],
  ['wisp', 1269],
  ['dropper', 1322],
  ['even-higher', 1332],
  ['leg-day', 1350],
  ['dash-training', 1374],
  ['wall-climb-boost', 1387],
  ['a-longer-jump', 1416],
  ['the-art-of-powerslide', 1444],
  ['mastering-long-jump', 1460],
  ['advancement-alpha', 1489],
  ['advancement-beta', 1544],
  ['advancement-gamma', 1641],
];

const escape = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatTimestamp = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

export function renderVideo(slug, title) {
  const index = chapters.findIndex(([chapterSlug]) => chapterSlug === slug);
  if (index === -1) return '';

  const start = chapters[index][1];
  const end = chapters[index + 1]?.[1];
  const params = new URLSearchParams({ start: String(start), rel: '0', playsinline: '1', enablejsapi: '1' });
  if (typeof location !== 'undefined' && location.origin !== 'null') params.set('origin', location.origin);
  if (end) params.set('end', String(end));

  return `<div class="video-guide">
    <div class="video-frame">
      <iframe src="https://www.youtube-nocookie.com/embed/${VIDEO_ID}?${params}" title="Video guide for ${escape(title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
    </div>
    <p class="video-caption">Starts at ${formatTimestamp(start)}${end ? ` · stops at ${formatTimestamp(end)}` : ''}</p>
  </div>`;
}
