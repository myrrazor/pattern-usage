import { buildIndex, pathFor, reviewText, statusLabels, trace } from './graph.js';

import { newScan, scanBatch } from './scan.js';

const root = document.getElementById('pattern-ledger');
if (root) start(root);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function editorLink(value) {
  if (!value || !URL.canParse(value, location.href)) return '';
  const url = new URL(value, location.href);
  return url.origin === location.origin && ['http:', 'https:'].includes(url.protocol) ? url.href : '';
}

async function readPage(root, after) {
  const endpoint = new URL(root.dataset.endpoint, location.href);
  endpoint.searchParams.set('after', String(after));
  const headers = root.dataset.nonce ? { 'X-WP-Nonce': root.dataset.nonce } : {};
  const response = await fetch(endpoint, { headers, cache: 'no-store', signal: AbortSignal.timeout(30000) });
  if (response.status === 401 || response.status === 403) {
    throw new DOMException('Sign in to WordPress again, then reload this page.', 'NotAllowedError');
  }
  if (!response.ok) throw new Error('Check the connection and retry the scan.');
  const page = await response.json();
  if (Array.isArray(page.rows)) {
    page.rows = page.rows.map((row) => ({ ...row, editUrl: editorLink(row?.editUrl) }));
  }
  return page;
}

async function start(root, scan = newScan(), selection = {}) {
  const progress = element('p', 'pl-message', 'Reading the pattern index…');
  progress.setAttribute('role', 'status');
  root.replaceChildren(progress);
  root.setAttribute('aria-busy', 'true');
  try {
    await scanBatch(scan, (after) => readPage(root, after), (current) => {
      progress.textContent = `Reading the pattern index… ${current.rows.length} records checked.`;
    });
    render(root, scan, selection);
  } catch (error) {
    const box = element('section', 'pl-message');
    box.setAttribute('role', 'alert');
    if (error.name === 'NotAllowedError') {
      box.append(element('h2', '', 'Editor access required'), element('p', '', error.message));
    } else {
      const retry = element('button', 'pl-button', 'Retry scan');
      retry.addEventListener('click', () => start(root, scan, selection));
      const saved = scan.pages ? ` Retry from the last saved position (${scan.rows.length} records checked).` : '';
      box.append(element('h2', '', 'Scan paused'), element('p', '', error.message + saved), retry);
    }
    root.replaceChildren(box);
  } finally {
    root.setAttribute('aria-busy', 'false');
  }
}

function usageRow(index, nextHop, row) {
  const detail = element('details', 'pl-use');
  const summary = element('summary');
  const content = element('span', 'pl-item');
  content.append(element('small', '', row.type === 'page' ? 'Page' : 'Post'), element('strong', '', row.title));
  const reference = element('span', 'pl-reference', row.direct ? 'Direct' : 'Nested');
  const state = element('span', 'pl-state');
  state.dataset.status = row.status;
  state.textContent = statusLabels[row.status] ?? row.status;
  const caret = element('span', 'pl-caret', '⌄');
  caret.setAttribute('aria-hidden', 'true');
  summary.append(content, reference, state, caret);
  const route = element('div', 'pl-route');
  detail.append(summary, route);
  detail.addEventListener('toggle', () => {
    if (!detail.open || route.childElementCount) return;
    route.append(element('strong', '', 'Reference path'));
    const steps = element('ol');
    for (const node of pathFor(index, nextHop, row.id)) {
      steps.append(element('li', '', `${node.title} (#${node.id})`));
    }
    route.append(steps);
    if (row.editUrl) {
      const link = element('a', 'pl-edit-link', 'Open in WordPress');
      link.href = row.editUrl;
      route.append(link);
    }
  });
  return detail;
}

function render(root, dataset, selection) {
  const index = buildIndex(dataset.rows);
  const scannedAt = new Date().toISOString();
  const incomplete = Boolean(dataset.skipped || dataset.next !== null);
  const site = root.dataset.site;
  // All dynamic values enter the DOM through textContent or DOM properties.
  root.innerHTML = `
    <div class="pl-shell">
      <header class="pl-page-head">
        <div><h1>Pattern Usage</h1><p>Find the posts and pages to check before editing a synced pattern.</p></div>
        <span class="pl-site"></span>
      </header>
      <div class="pl-warning" role="status" hidden></div>
      <div class="pl-workspace">
        <aside class="pl-library" aria-labelledby="pl-library-title">
          <h2 id="pl-library-title">Synced patterns</h2>
          <div class="pl-patterns"></div>
          <div class="pl-scope"><span class="pl-coverage"></span>
            <button type="button" class="pl-rescan">Refresh index</button>
            <details class="pl-scan-details"><summary>Scan details</summary><div></div></details></div>
        </aside>
        <section class="pl-detail" aria-labelledby="pl-pattern-title">
          <header class="pl-pattern-head"><h2 id="pl-pattern-title"></h2>
            <button class="pl-button pl-export" type="button"></button>
          </header>
          <div class="pl-filters">
            <div class="pl-paths" role="group" aria-label="Filter by reference path"></div>
            <label><span class="pl-sr">Filter usage by status</span><select class="pl-status"></select></label>
          </div>
          <div class="pl-table-label" aria-hidden="true"><span>Post or page</span><span>Path</span><span>Status</span><span></span></div>
          <div class="pl-rows"></div>
          <nav class="pl-pagination" aria-label="Usage pages" hidden>
            <button type="button" class="pl-prev">Previous</button>
            <span class="pl-range" aria-live="polite"></span>
            <button type="button" class="pl-next">Next</button>
          </nav>
        </section>
      </div>
    </div>`;
  const find = (selector) => root.querySelector(selector);
  find('.pl-site').textContent = [site, root.dataset.mode].filter(Boolean).join(' · ');
  const contentCount = index.byId.size - index.patterns.length;
  find('.pl-coverage').textContent = `${contentCount} posts and pages indexed`;
  const details = find('.pl-scan-details div');
  details.append(element('p', '', `${dataset.rows.length} editable records in ${dataset.pages} ${dataset.pages === 1 ? 'request' : 'requests'}.`));
  if (dataset.cacheReported) {
    details.append(element('p', '', `${dataset.reused} reused saved references. ${dataset.rows.length - dataset.reused} needed parsing.`));
  }
  find('.pl-rescan').addEventListener('click', () => start(root, newScan(), selection));
  if (incomplete) {
    const issues = [];
    if (dataset.skipped) issues.push(`${dataset.skipped} oversized item(s) omitted`);
    if (dataset.next !== null) issues.push('more records are available');
    const warning = find('.pl-warning');
    warning.textContent = 'Partial index · ' + issues.join(' · ') + '. Verify coverage before editing.';
    if (dataset.next !== null) {
      const resume = element('button', 'pl-button', 'Continue scan');
      resume.type = 'button';
      resume.addEventListener('click', () => start(root, dataset, selection));
      warning.append(' ', resume);
    }
    warning.hidden = false;
  }
  if (!index.patterns.length) {
    const message = dataset.next === null ? 'Create a synced pattern in WordPress, then refresh the index.' : 'Continue the scan to check the remaining records.';
    find('.pl-detail').replaceChildren(element('h2', '', 'No synced patterns found'), element('p', '', message));
    return;
  }

  const statusFilter = find('.pl-status');
  const pathButtons = new Map();
  let pathFilter = 'All';
  let pageNumber = 0;
  for (const path of ['All', 'Direct', 'Nested']) {
    const button = element('button', 'pl-path');
    button.type = 'button';
    button.addEventListener('click', () => {
      pathFilter = path;
      pageNumber = 0;
      displayRows();
    });
    pathButtons.set(path, button);
    find('.pl-paths').append(button);
  }
  const restoreView = index.byId.get(selection.id)?.type === 'wp_block';
  let selected = restoreView ? selection.id : dataset.rows.find((row) => row.type === 'wp_block').id;
  let report;
  const buttons = new Map();
  const library = find('.pl-patterns');
  for (const pattern of index.patterns) {
    const button = element('button', 'pl-pattern');
    button.type = 'button';
    button.append(element('strong', '', pattern.title), element('small', '', `#${pattern.id}`));
    button.addEventListener('click', () => {
      selected = pattern.id;
      choose();
    });
    buttons.set(pattern.id, button);
    library.append(button);
  }

  function displayRows() {
    const matching = report.uses.filter((row) => !statusFilter.value || row.status === statusFilter.value);
    const direct = matching.filter((row) => row.direct);
    const nested = matching.filter((row) => !row.direct);
    const groups = { All: matching, Direct: direct, Nested: nested };
    for (const [path, button] of pathButtons) {
      button.textContent = `${path} (${groups[path].length})`;
      button.setAttribute('aria-pressed', String(path === pathFilter));
    }
    const rows = groups[pathFilter];
    const list = find('.pl-rows');
    list.replaceChildren();
    const begin = pageNumber * 50;
    for (const row of rows.slice(begin, begin + 50)) {
      list.append(usageRow(index, report.nextHop, row));
    }
    find('.pl-pagination').hidden = rows.length <= 50;
    find('.pl-prev').disabled = pageNumber === 0;
    find('.pl-next').disabled = begin + 50 >= rows.length;
    find('.pl-range').textContent = rows.length ? `${begin + 1}–${Math.min(begin + 50, rows.length)} of ${rows.length}` : '';
    Object.assign(selection, { id: selected, path: pathFilter, status: statusFilter.value });
    if (!rows.length) list.append(element('p', 'pl-empty', 'No visible posts or pages match this selection.'));
  }

  function choose(restore = false) {
    report = trace(index, selected);
    for (const [id, btn] of buttons) btn.setAttribute('aria-pressed', String(id === selected));
    find('#pl-pattern-title').textContent = index.byId.get(selected).title;
    const count = report.uses.length;
    find('.pl-export').textContent = `Export all ${count} ${count === 1 ? 'use' : 'uses'}`;
    pageNumber = 0;
    pathFilter = restore && pathButtons.has(selection.path) ? selection.path : 'All';
    statusFilter.replaceChildren(new Option('All statuses', ''));
    for (const status of [...new Set(report.uses.map((row) => row.status))].sort()) {
      statusFilter.add(new Option(statusLabels[status] ?? status, status));
    }
    if (restore && report.uses.some((row) => row.status === selection.status)) statusFilter.value = selection.status;
    displayRows();
  }
  statusFilter.addEventListener('change', () => {
    pageNumber = 0;
    displayRows();
  });
  find('.pl-prev').addEventListener('click', () => { pageNumber--; displayRows(); });
  find('.pl-next').addEventListener('click', () => { pageNumber++; displayRows(); });
  find('.pl-export').addEventListener('click', () => {
    const text = reviewText(index, selected, report, site, incomplete, scannedAt);
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = element('a');
    a.href = url;
    a.download = `pattern-${selected}-review.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  choose(restoreView);
}
