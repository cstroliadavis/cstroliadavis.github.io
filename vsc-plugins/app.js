/**
 * Unlisted VS Code Plugins download directory.
 * Renders plugin metadata cards with direct .vsix and .zip downloads.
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
  return `${Math.max(1, Math.round(bytes / BYTES_PER_KB))} KB`;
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
 * Creates a plugin card with description, metadata, and VSIX/ZIP download actions.
 * @param {object} plugin
 * @returns {HTMLElement}
 */
function buildPluginCard(plugin) {
  const card = el('article', 'vp-card');

  const head = el('div', 'vp-card-head');
  const titleWrap = el('div');
  titleWrap.append(el('h2', 'vp-card-title', plugin.name));
  titleWrap.append(el('p', 'vp-card-id', `${plugin.publisher}.${plugin.id}`));
  head.append(titleWrap, el('span', 'vp-version', `v${plugin.version}`));

  const desc = el('p', 'vp-card-desc', plugin.description);

  const badges = el('div', 'vp-badges');
  if (plugin.vscodeEngine) {
    badges.append(el('span', 'vp-badge', `VS Code ${plugin.vscodeEngine}`));
  }
  for (const tag of plugin.tags ?? []) {
    badges.append(el('span', 'vp-badge', tag));
  }

  const metaParts = [];
  if (plugin.updatedAt) metaParts.push(`Updated ${plugin.updatedAt}`);
  if (plugin.vsix?.sizeBytes) metaParts.push(`VSIX ${formatSize(plugin.vsix.sizeBytes)}`);
  if (plugin.zip?.sizeBytes) metaParts.push(`ZIP ${formatSize(plugin.zip.sizeBytes)}`);
  const meta = el('p', 'vp-meta', metaParts.join(' \u00B7 '));

  const actions = el('div', 'vp-actions');
  if (plugin.vsix) {
    const vsixBtn = el('a', 'vp-btn vp-btn-primary', 'Download .vsix');
    vsixBtn.href = encodeAssetPath(plugin.vsix.src);
    vsixBtn.download = plugin.vsix.filename;
    actions.append(vsixBtn);
  }
  if (plugin.zip) {
    const zipBtn = el('a', 'vp-btn', 'Download .zip');
    zipBtn.href = encodeAssetPath(plugin.zip.src);
    zipBtn.download = plugin.zip.filename;
    zipBtn.title = 'ZIP archive containing the .vsix package';
    actions.append(zipBtn);
  }

  card.append(head, desc, badges, meta, actions);

  if (plugin.vsix?.filename) {
    const cmdText = `code --install-extension ${plugin.vsix.filename}`;
    const installRow = el('div', 'vp-install');
    installRow.append(el('code', 'vp-install-cmd', cmdText));

    const copyBtn = el('button', 'vp-btn vp-copy-btn', 'Copy CLI');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(cmdText);
        copyBtn.textContent = 'Copied';
        window.setTimeout(() => {
          copyBtn.textContent = 'Copy CLI';
        }, 1600);
      } catch {
        copyBtn.textContent = 'Copy failed';
      }
    });
    installRow.append(copyBtn);
    card.append(installRow);
  }

  return card;
}

/**
 * Creates the plugin directory controller managing search filtering and rendering.
 * @returns {{ init: () => Promise<void> }}
 */
function createPluginsApp() {
  const _ = {
    manifest: null,
    pageStats: document.getElementById('page-stats'),
    query: '',
    root: document.getElementById('app-root'),
    searchInput: document.getElementById('search-input'),
  };

  function render() {
    if (!_.manifest) return;
    const q = _.query.trim().toLowerCase();
    const plugins = _.manifest.plugins ?? [];
    const visible = plugins.filter((p) => {
      if (!q) return true;
      const haystack = [
        p.name,
        p.id,
        p.publisher,
        p.description,
        ...(p.tags ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    const totalLabel = plugins.length === 1 ? '1 plugin' : `${plugins.length} plugins`;
    _.pageStats.textContent = q
      ? `${visible.length} of ${totalLabel}`
      : totalLabel;

    _.root.replaceChildren();
    if (visible.length === 0) {
      _.root.append(el('p', 'vp-status', 'No matching plugins.'));
      return;
    }

    const grid = el('div', 'vp-grid');
    for (const plugin of visible) grid.append(buildPluginCard(plugin));
    _.root.append(grid);
  }

  function bindEvents() {
    _.searchInput.addEventListener('input', (evt) => {
      _.query = evt.target.value;
      render();
    });
  }

  async function init() {
    bindEvents();
    try {
      const resp = await fetch('manifest.json', { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      _.manifest = await resp.json();
      render();
    } catch (err) {
      _.root.replaceChildren(
        el('p', 'vp-status', `Could not load manifest: ${err.message}`),
      );
    }
  }

  return { init };
}

createPluginsApp().init();
