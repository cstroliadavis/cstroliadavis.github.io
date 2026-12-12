/**
 * Unlisted Office Views gallery application.
 * Renders backdrop folders, office image grids, looping video previews, and direct downloads.
 */

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = 1024 * 1024;

/**
 * Formats a byte count into a compact human-readable size label.
 * @param {number} bytes
 * @returns {string}
 */
function formatSize(bytes) {
  if (bytes >= BYTES_PER_MB) return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`;
  return `${Math.round(bytes / BYTES_PER_KB)} KB`;
}

/**
 * Encodes a relative asset path segment by segment for safe URLs.
 * @param {string} relPath
 * @returns {string}
 */
function encodeAssetPath(relPath) {
  return relPath.split('/').map(encodeURIComponent).join('/');
}

/**
 * Creates a DOM element with optional class name and text content.
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Creates a folder overview card for the top-level backdrop grid.
 * @param {object} folder
 * @returns {HTMLElement}
 */
function buildFolderCard(folder) {
  const card = el('article', 'ov-card');
  const link = el('a', 'ov-folder-link');
  link.href = `#${encodeURIComponent(folder.id)}`;

  const thumbWrap = el('div', 'ov-thumb-wrap');
  const img = el('img', 'ov-thumb');
  img.src = encodeAssetPath(folder.cover);
  img.alt = `${folder.title} preview`;
  img.loading = 'lazy';
  img.decoding = 'async';
  thumbWrap.append(img);

  if (folder.videoCount > 0) {
    thumbWrap.append(el('span', 'ov-play-badge', `\u25B6 ${folder.videoCount} loops`));
  }

  const body = el('div', 'ov-card-body');
  body.append(el('h2', 'ov-card-title', folder.title));

  const badges = el('div', 'ov-badges');
  badges.append(el('span', 'ov-badge', `${folder.imageCount} images`));
  if (folder.videoCount > 0) {
    badges.append(el('span', 'ov-badge ov-badge-video', `${folder.videoCount} videos`));
  }

  link.append(thumbWrap, body, badges);
  card.append(link);
  return card;
}

/**
 * Creates a media card (image or looping video) with lightbox preview and direct download button.
 * @param {object} item
 * @param {boolean} isVideo
 * @param {(item: object, isVideo: boolean) => void} onPreview
 * @returns {HTMLElement}
 */
function buildMediaCard(item, isVideo, onPreview) {
  const card = el('article', 'ov-card');
  const thumbBtn = el('button', 'ov-thumb-btn');
  thumbBtn.type = 'button';
  thumbBtn.setAttribute('aria-label', `Preview ${item.label}`);
  thumbBtn.addEventListener('click', () => onPreview(item, isVideo));

  const thumbWrap = el('div', 'ov-thumb-wrap');
  const img = el('img', 'ov-thumb');
  img.src = encodeAssetPath(item.thumb);
  img.alt = `${item.label} thumbnail`;
  img.loading = 'lazy';
  img.decoding = 'async';
  thumbWrap.append(img);

  if (isVideo) {
    thumbWrap.append(el('span', 'ov-play-badge', `\u25B6 ${item.durationSec}s loop`));
  }

  thumbBtn.append(thumbWrap);

  const body = el('div', 'ov-card-body');
  const info = el('div');
  info.append(el('h3', 'ov-card-title', item.label));
  const metaText = isVideo
    ? `MP4 \u00B7 ${item.durationSec}s \u00B7 ${formatSize(item.sizeBytes)}`
    : `JPEG \u00B7 1920\u00D71080 \u00B7 ${formatSize(item.sizeBytes)}`;
  info.append(el('p', 'ov-card-meta', metaText));
  body.append(info);

  const actions = el('div', 'ov-card-actions');
  const dl = el('a', 'ov-btn ov-btn-primary', isVideo ? 'Download MP4' : 'Download Image');
  dl.href = encodeAssetPath(item.src);
  dl.download = item.filename;
  actions.append(dl);

  card.append(thumbBtn, body, actions);
  return card;
}

/**
 * Creates the gallery controller managing hash navigation, filtering, and lightbox previews.
 * @returns {{ init: () => Promise<void> }}
 */
function createGalleryApp() {
  const _ = {
    backLink: document.getElementById('back-link'),
    dialog: document.getElementById('preview-dialog'),
    dialogBody: document.getElementById('dialog-body'),
    dialogClose: document.getElementById('dialog-close'),
    dialogDownload: document.getElementById('dialog-download'),
    dialogTitle: document.getElementById('dialog-title'),
    manifest: null,
    onlyVideos: false,
    pageStats: document.getElementById('page-stats'),
    pageTitle: document.getElementById('page-title'),
    query: '',
    root: document.getElementById('app-root'),
    searchInput: document.getElementById('search-input'),
    toolbar: document.getElementById('toolbar'),
    videosToggle: document.getElementById('videos-toggle'),
  };

  function closePreview() {
    _.dialogBody.replaceChildren();
    if (_.dialog.open) _.dialog.close();
  }

  function openPreview(item, isVideo) {
    _.dialogTitle.textContent = `${item.label} (${item.filename})`;
    _.dialogDownload.href = encodeAssetPath(item.src);
    _.dialogDownload.download = item.filename;
    _.dialogBody.replaceChildren();

    if (isVideo) {
      const video = el('video', 'ov-dialog-media');
      video.src = encodeAssetPath(item.src);
      video.autoplay = true;
      video.controls = true;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      _.dialogBody.append(video);
    } else {
      const img = el('img', 'ov-dialog-media');
      img.src = encodeAssetPath(item.src);
      img.alt = item.filename;
      _.dialogBody.append(img);
    }

    _.dialog.showModal();
  }

  function renderIndex() {
    const q = _.query.trim().toLowerCase();
    const visible = _.manifest.folders.filter((f) => {
      if (_.onlyVideos && f.videoCount === 0) return false;
      if (!q) return true;
      return f.title.toLowerCase().includes(q) || f.id.toLowerCase().includes(q);
    });

    _.backLink.hidden = true;
    _.toolbar.hidden = false;
    _.pageTitle.textContent = 'Office Views';
    _.pageStats.textContent =
      `${visible.length} of ${_.manifest.folderCount} backdrops \u00B7 ` +
      `${_.manifest.totalImages} images \u00B7 ${_.manifest.totalVideos} videos`;

    _.root.replaceChildren();
    if (visible.length === 0) {
      _.root.append(el('p', 'ov-status', 'No matching backdrops.'));
      return;
    }

    const grid = el('div', 'ov-grid');
    for (const folder of visible) grid.append(buildFolderCard(folder));
    _.root.append(grid);
  }

  function renderFolder(folder) {
    _.backLink.hidden = false;
    _.toolbar.hidden = true;
    _.pageTitle.textContent = folder.title;
    const statsParts = [`${folder.imageCount} images`];
    if (folder.videoCount > 0) statsParts.push(`${folder.videoCount} looping videos`);
    _.pageStats.textContent = statsParts.join(' \u00B7 ');

    _.root.replaceChildren();

    if (folder.videos.length > 0) {
      const videoSec = el('section', 'ov-section');
      videoSec.append(el('h2', 'ov-section-title', `Looping Videos (${folder.videos.length})`));
      const videoGrid = el('div', 'ov-grid');
      for (const vid of folder.videos) videoGrid.append(buildMediaCard(vid, true, openPreview));
      videoSec.append(videoGrid);
      _.root.append(videoSec);
    }

    if (folder.images.length > 0) {
      const imgSec = el('section', 'ov-section');
      imgSec.append(el('h2', 'ov-section-title', `Office Images (${folder.images.length})`));
      const imgGrid = el('div', 'ov-grid');
      for (const img of folder.images) imgGrid.append(buildMediaCard(img, false, openPreview));
      imgSec.append(imgGrid);
      _.root.append(imgSec);
    }

    window.scrollTo({ top: 0 });
  }

  function renderRoute() {
    if (!_.manifest) return;
    const rawHash = window.location.hash.replace(/^#/, '');
    if (!rawHash) {
      renderIndex();
      return;
    }
    let folderId = rawHash;
    try {
      folderId = decodeURIComponent(rawHash);
    } catch {
      renderIndex();
      return;
    }
    const folder = _.manifest.folders.find((f) => f.id === folderId);
    if (!folder) {
      renderIndex();
      return;
    }
    renderFolder(folder);
  }

  function bindEvents() {
    _.searchInput.addEventListener('input', (evt) => {
      _.query = evt.target.value;
      renderIndex();
    });
    _.videosToggle.addEventListener('click', () => {
      _.onlyVideos = !_.onlyVideos;
      _.videosToggle.setAttribute('aria-pressed', String(_.onlyVideos));
      renderIndex();
    });
    _.dialogClose.addEventListener('click', closePreview);
    _.dialog.addEventListener('click', (evt) => {
      if (evt.target === _.dialog) closePreview();
    });
    _.dialog.addEventListener('close', () => _.dialogBody.replaceChildren());
    window.addEventListener('hashchange', renderRoute);
  }

  async function init() {
    bindEvents();
    try {
      const resp = await fetch('manifest.json');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      _.manifest = await resp.json();
      renderRoute();
    } catch (err) {
      _.root.replaceChildren(el('p', 'ov-status', `Could not load manifest: ${err.message}`));
    }
  }

  return { init };
}

createGalleryApp().init();
