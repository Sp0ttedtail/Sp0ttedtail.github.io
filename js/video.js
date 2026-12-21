const VIDEO_ID = 'X9pFD_0tTeU';

const chapters = [
  ['crystal', 52],
  ['genesis', 90],
  ['glass', 130],
  ['riser', 174],
  ['solar', 214],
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

  return `<div class="video-guide">
    <div class="video-frame">
      <button class="video-launch" type="button" data-start="${start}" data-end="${end || ''}" data-title="${escape(title)}" aria-label="Play video guide for ${escape(title)}">
        <img src="https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg" alt="" loading="lazy" decoding="async">
        <span class="video-play" aria-hidden="true">▶</span>
      </button>
    </div>
    <p class="video-caption">Click to load · starts at ${formatTimestamp(start)}${end ? ` · stops at ${formatTimestamp(end)}` : ''}</p>
  </div>`;
}

export function activateVideos(container) {
  container.addEventListener('click', (event) => {
    const button = event.target.closest('.video-launch');
    if (!button || !container.contains(button)) return;

    const params = new URLSearchParams({
      start: button.dataset.start,
      rel: '0',
      playsinline: '1',
      enablejsapi: '1',
      autoplay: '1',
    });
    if (typeof location !== 'undefined' && location.origin !== 'null') params.set('origin', location.origin);
    if (button.dataset.end) params.set('end', button.dataset.end);

    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${VIDEO_ID}?${params}`;
    iframe.title = `Video guide for ${button.dataset.title}`;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture';
    iframe.allowFullscreen = true;
    button.replaceWith(iframe);
  });
}
