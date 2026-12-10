const byTitle = (a, b) => a.title.localeCompare(b.title) || a.id - b.id;
export const statusLabels = { publish: 'Published', future: 'Scheduled', draft: 'Draft', pending: 'Pending', private: 'Private' };

export function buildIndex(rows) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const patterns = rows.filter((row) => row.type === 'wp_block').sort(byTitle);
  const parents = new Map();
  for (const row of rows) {
    for (const target of new Set(row.refs)) {
      if (byId.get(target)?.type !== 'wp_block') continue;
      if (!parents.has(target)) parents.set(target, []);
      parents.get(target).push(row.id);
    }
  }
  for (const ids of parents.values()) ids.sort((a, b) => a - b);
  return { byId, patterns, parents };
}

// Breadth-first reverse traversal gives one shortest path per document.
// A predecessor map avoids copying paths for every node in a deep pattern chain.
export function trace(index, selected) {
  if (index.byId.get(selected)?.type !== 'wp_block') return { uses: [], nextHop: new Map() };
  const nextHop = new Map([[selected, null]]);
  const queue = [selected];
  const uses = [];
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    for (const parent of index.parents.get(current) ?? []) {
      if (nextHop.has(parent)) continue;
      nextHop.set(parent, current);
      const row = index.byId.get(parent);
      if (row.type === 'wp_block') queue.push(parent);
      else uses.push({ ...row, direct: current === selected });
    }
  }
  return { uses: uses.sort(byTitle), nextHop };
}

export function pathFor(index, nextHop, start) {
  const result = [];
  for (let id = start; id != null && nextHop.has(id); id = nextHop.get(id)) {
    result.push(index.byId.get(id));
  }
  return result;
}

export function reviewText(index, selected, report, site, incomplete, scannedAt) {
  const pattern = index.byId.get(selected);
  const lines = [
    'Pattern Usage · Review checklist', site, `Scan completed: ${scannedAt}`,
    `Pattern: ${pattern.title} (#${selected})`,
    `Affected posts and pages: ${report.uses.length}`,
    incomplete ? 'Scan is partial. Check the items the scan skipped.' : 'Scanned posts, pages, and patterns you can edit.',
    ''
  ];
  for (const row of report.uses) {
    const path = pathFor(index, report.nextHop, row.id).map((doc) => `${doc.title.replace(/[\r\n\t]/g, ' ')} (#${doc.id})`);
    lines.push(`[ ] ${statusLabels[row.status] ?? row.status} · ${row.type} · ${path.join(' → ')}`);
    if (row.editUrl) lines.push(`    ${row.editUrl}`);
  }
  return lines.join('\n') + '\n';
}
