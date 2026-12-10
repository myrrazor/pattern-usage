export function newScan() {
  return { rows: [], next: 0, pages: 0, skipped: 0, reused: 0, cacheReported: true };
}

// Validate a full page before advancing the cursor. The caller can retry a failed
// page against the same scan without appending duplicate or out-of-order rows.
export async function scanBatch(scan, readPage, onPage, limit = 100) {
  for (let step = 0; step < limit && scan.next !== null; step++) {
    const page = await readPage(scan.next);
    const { rows, next, skipped, reused } = page;
    if (!Array.isArray(rows) || !Number.isSafeInteger(skipped) || skipped < 0) {
      throw new Error('The site returned an incomplete scan page.');
    }
    if (next !== null && (!Number.isSafeInteger(next) || next <= scan.next)) {
      throw new Error('The site returned an invalid page cursor.');
    }
    let previous = scan.next;
    for (const row of rows) {
      if (!Number.isSafeInteger(row?.id) || row.id <= previous || (next !== null && row.id > next) ||
          typeof row.title !== 'string' || typeof row.status !== 'string' || !Array.isArray(row.refs) ||
          !['page', 'post', 'wp_block'].includes(row.type) || !row.refs.every((id) => Number.isSafeInteger(id) && id > 0)) {
        throw new Error('The site returned an invalid document in this page.');
      }
      previous = row.id;
    }
    scan.rows.push(...rows);
    scan.next = next;
    scan.pages++;
    scan.skipped += skipped;
    if (Number.isSafeInteger(reused) && reused >= 0 && reused <= rows.length) scan.reused += reused;
    else scan.cacheReported = false;
    onPage(scan);
  }
  return scan;
}
