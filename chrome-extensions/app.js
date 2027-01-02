/**
 * Unlisted Chrome Extensions download directory.
 * Renders extension metadata cards with minified/unminified .zip and optional .crx downloads.
 */

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = 1024 * 1024;

/**
 * Builds an extension download card with badges, metadata, and archive links.
 */
function buildExtensionCard(ext) {
  const card = el('article', 'ce-card');
  const head = el('div', 'ce-card-head');
  const titleWrap = el('div');

  titleWrap.append(el('h2', 'ce-card-title', ext.name));
  titleWrap.append(el('p', 'ce-card-id', ext.id));
  head.append(titleWrap, el('span', 'ce-version', `v${ext.version}`));

  const desc = el('p', 'ce-card-desc', ext.description);
  const badges = el('div', 'ce-badges');

  if (ext.minChromeVersion) {
    badges.append(el('span', 'ce-badge', `Chrome ${ext.minChromeVersion}+`));
  }

  for (const tag of ext.tags ?? []) {
    badges.append(el('span', 'ce-badge', tag));
  }

  const metaParts = [];

  if (ext.updatedAt) metaParts.push(`Updated ${ext.updatedAt}`);
  if (ext.zip?.sizeBytes) metaParts.push(`ZIP ${formatSize(ext.zip.sizeBytes)}`);
  if (ext.crx?.sizeBytes) metaParts.push(`CRX ${formatSize(ext.crx.sizeBytes)}`);

  const meta = el('p', 'ce-meta', metaParts.join(' \u00B7 '));
  const actions = el('div', 'ce-actions');

  if (ext.zip) {
    const zipBtn = el('a', 'ce-btn ce-btn-primary', 'Download .zip');

    Object.assign(zipBtn, {
      download: ext.zip.filename,
      href: encodeAssetPath(ext.zip.src),
      title: 'Extract and load via chrome://extensions -> Load unpacked',
    });
    actions.append(zipBtn);
  }

  if (ext.crx) {
    const crxBtn = el('a', 'ce-btn', 'Download .crx');

    Object.assign(crxBtn, {
      download: ext.crx.filename,
      href: encodeAssetPath(ext.crx.src),
      title: 'Signed CRX3 archive for enterprise policy or inspection',
    });
    actions.append(crxBtn);
  }

  card.append(head, desc, badges, meta, actions);

  if (!ext.crx) {
    card.append(
      el('p', 'ce-crx-note', 'Signed .crx not yet published (add CRX_PRIVATE_KEY secret in CI).'),
    );
  }

  return card;
}

/**
 * Creates the directory controller managing manifest loading and search filtering.
 */
function createExtensionsApp() {
  const _ = {
    manifest: null,
    pageStats: document.getElementById('page-stats'),
    query: '',
    root: document.getElementById('app-root'),
    searchInput: document.getElementById('search-input'),
  };

  function bindEvents() {
    _.searchInput.addEventListener('input', (evt) => {
      _.query = evt.target.value;
      render();
    });
  }

  async function init() {
    bindEvents();

    try {
      const resp = await fetch('manifest.json');

      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      _.manifest = await resp.json();
      render();
    } catch (err) {
      _.root.replaceChildren(el('p', 'ce-status', `Could not load manifest: ${err.message}`));
    }
  }

  function render() {
    if (!_.manifest) return;

    const q = _.query.trim().toLowerCase();
    const extensions = _.manifest.extensions ?? [];
    const visible = extensions.filter((ext) => matchesQuery(ext, q));
    const totalLabel = extensions.length === 1 ? '1 build' : `${extensions.length} builds`;

    _.pageStats.textContent = q ? `${visible.length} of ${totalLabel}` : totalLabel;
    _.root.replaceChildren();

    if (visible.length === 0) {
      _.root.append(el('p', 'ce-status', 'No matching extensions.'));

      return;
    }

    const grid = el('div', 'ce-grid');

    for (const ext of visible) {
      grid.append(buildExtensionCard(ext));
    }

    _.root.append(grid);
  }

  return { init };
}

/**
 * Creates a DOM element with optional class name and text content.
 */
function el(tag, className, text) {
  const node = document.createElement(tag);

  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;

  return node;
}

/**
 * Encodes a relative asset path segment by segment for safe URLs.
 */
function encodeAssetPath(relPath) {
  return relPath.split('/').map(encodeURIComponent).join('/');
}

/**
 * Formats a byte count into a compact human-readable size label.
 */
function formatSize(bytes) {
  if (bytes >= BYTES_PER_MB) return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`;

  return `${Math.max(1, Math.round(bytes / BYTES_PER_KB))} KB`;
}

/**
 * Tests whether an extension entry matches the current search query.
 */
function matchesQuery(ext, query) {
  if (!query) return true;

  const haystack = [ext.name, ext.id, ext.description, ext.variant, ...(ext.tags ?? [])]
    .join(' ')
    .toLowerCase();

  return haystack.includes(query);
}

createExtensionsApp().init();
