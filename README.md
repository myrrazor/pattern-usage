# pattern-usage

Before editing a synced WordPress pattern, see which posts and pages will need a second look. Pattern Usage follows references through other patterns and exports a checklist for the editor reviewing the change.

## Run the local demo

With Node.js 22.13 or later and npm installed, run these commands in this folder.

```sh
npm ci
npm start
```

Open [the demo at 127.0.0.1:4311](http://127.0.0.1:4311). It comes with four patterns and nine fictional posts and pages. The first install needs internet access. After that, the demo runs offline without a WordPress account.

## Trace a scheduled story

1. Select **Harbor safety notice**. Four items use it directly, and three include it through another pattern.
2. Click **Nested (3)**. In **All statuses**, choose **Scheduled**. One story remains.
3. Expand **The Sunday coast dispatch**. Its reference path goes through **Weekend briefing** and **Field report footer** before reaching the notice.
4. Click **Export all 7 uses**. Open `pattern-204-review.txt` in your downloads to see all seven items, including the six hidden by your filters.

Click **Refresh index** to scan again. If the connection drops during a scan, restore it and click **Retry scan**. To stop the demo, press Ctrl+C in the terminal. Restart it with `npm start`.

[Desktop screenshot](docs/pattern-ledger.png) · [Mobile screenshot](docs/pattern-ledger-mobile.png) · [WordPress admin screenshot](docs/wordpress-admin.png)

## Use it on a site

The plugin reads saved posts, pages, and synced patterns the signed-in editor can edit. A detached copy has its own content and won't appear as a synced use. The WordPress checklist includes editor links for the affected posts and pages.

[Install the WordPress plugin](docs/wordpress.md) · [Development and tests](docs/development.md) · [Research and product rationale](docs/research.md)
