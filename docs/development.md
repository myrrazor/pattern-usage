# Development and tests

The local server uses WordPress's JavaScript block parser on the newsroom fixtures. The PHP plugin uses the native WordPress parser. Both supply the same browser interface. [Demo server](../demo/server.js) · [Fixtures](../demo/fixtures.js) · [Plugin](../pattern-ledger/pattern-ledger.php) · [Interface](../pattern-ledger/assets/main.js)

Follow the [demo setup](../README.md) to install dependencies and start the server. To use a different port, set `PORT` before running `npm start`. For example, on macOS or Linux run `PORT=4471 npm start`, then open [127.0.0.1:4471](http://127.0.0.1:4471).

## Scan rules

- Both parsers read saved Gutenberg blocks, including groups. The index tracks references by pattern ID. A breadth-first search finds one shortest path per post. Visited IDs stop cycles and duplicate placements. When a post includes the same pattern directly and indirectly, it appears under Direct. [WordPress block parser](https://developer.wordpress.org/reference/functions/parse_blocks/)
- The REST route requires `edit_others_posts` and checks `edit_post` on each item. WordPress verifies the session nonce. The response contains titles, IDs, statuses, references, and editor links. An inaccessible intermediate pattern can hide a path. [REST authentication](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/)
- The REST route reads up to 50 IDs per request. After 100 requests, **Continue scan** reads the next batch. A network failure retries from the last complete page. The browser holds the index in the tab and displays up to 50 matching posts at a time. Reloading starts a new scan. A concurrent edit can affect later pages.
- Partial-result warnings and exclusions are listed in the [WordPress guide](wordpress.md#what-a-scan-includes).

## Repeat scans

WordPress checks object permissions on every request. For each editable body, the default parser's reference IDs are cached in a WordPress transient for up to 24 hours. Its key includes a SHA-256 digest of the exact content, the WordPress version, and a format version. Editing a post changes the digest even if two saves share a timestamp. Reverting to identical content can reuse the previous result.

The cache holds reference IDs only. The route reads titles, statuses, and edit links each time. A site with custom parser hooks bypasses the shared cache because its parser can depend on the current request. Expired or malformed entries trigger a parse, and a failed cache write still returns current references. WordPress can evict transients early. The scan still reads and hashes the editable bodies. [WordPress Transients API](https://developer.wordpress.org/apis/transients/)

On the local WordPress test site, a first scan parsed 51 distinct post bodies. An unchanged scan parsed zero. After one edit, the next scan parsed one and returned the updated reference. These counts measure parser work. Database queries, page rendering, and network time also affect the time an editor waits.

## Run the tests

Run `npm test` for the parser, graph, and HTTP tests. For the browser tests, leave the demo running and open a second terminal in the repository root. Run these commands in a Python environment with Playwright installed.

```sh
python3 -m playwright install chromium
python3 tests/browser.py
```

If Chromium is already installed, set `CHROMIUM_PATH` to the executable and skip the browser download. The test uses port 4311. Set `DEMO_URL` if your demo uses a different port. Add `--screenshots` to regenerate the desktop and mobile demo images.

For the WordPress suite, activate the plugin on a disposable installation. The suite creates and removes its own posts and users.

```sh
WP_ROOT=/absolute/path/to/disposable/wordpress php tests/wordpress.php --disposable
```

The 17 native checks passed on MySQL 8.0.46 with WordPress 6.5/PHP 7.4.33 and WordPress 6.8.3/PHP 8.4.28. They also passed on WordPress 6.8.3 with SQLite. The suite checks cache hits and failures, edits, revoked permissions, custom parsers, and multi-page scans. CI runs both MySQL configurations.

Browser and Node checks ran on Chromium 156 and Node 24.22.3. A signed-in browser verified the editor links in a downloaded WordPress checklist.

The code uses [GPL-2.0-or-later](../LICENSE). The bundled fonts use the [SIL Open Font License](../pattern-ledger/assets/fonts).

[Local demo](../README.md) · [WordPress installation](wordpress.md)
