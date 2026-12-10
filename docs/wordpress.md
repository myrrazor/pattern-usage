# Use Pattern Usage on WordPress

Use a WordPress installation with the block editor, WordPress 6.5 or later, and PHP 7.4 or later. The plugin runs on PHP. Choose either installation method.

## Install from a folder

1. Copy the [pattern-ledger folder](../pattern-ledger) into your site's `wp-content/plugins/` directory.
2. In WordPress, open **Plugins** and activate **Pattern Usage**.

## Install from a ZIP

With Python 3 and npm available, run `npm run pack:plugin` from the repository root. In WordPress, choose **Plugins > Add New Plugin > Upload Plugin**, select `dist/pattern-ledger.zip`, and activate **Pattern Usage**.

## Review a pattern

As an editor or administrator, open **Tools > Pattern Usage** and select one of your site's synced patterns. Expand a post or page to read its reference path. Click **Open in WordPress** to check the content in the editor. The export also includes a link for each item.

Click **Refresh index** after changing a pattern. Your pattern and filters stay selected when they still apply. Open **Scan details** to see how many records reused saved references.

## What a scan includes

The list covers saved posts, pages, and synced patterns you can edit on the current site. The plugin checks each item's permissions. If you can't edit a pattern in the middle of a path, the scan can miss a post beyond it. Templates, custom post types, detached copies, and references added at render time are outside the scan. A pattern override can change what a reader sees on an individual placement.

A large site pauses after 100 requests. Click **Continue scan** to keep the records already checked. A body larger than 1 MiB is skipped. The screen and export mark incomplete scans as partial. If your editor session expires, sign in and reload the page to start a new scan.

[WordPress admin screenshot](wordpress-admin.png) · [Local demo](../README.md)
