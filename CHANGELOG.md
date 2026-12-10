# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-09

### Added

- WordPress plugin (WordPress 6.5 or later, PHP 7.4 or later) that lists the saved posts, pages, and synced patterns using a selected synced pattern, including uses that reach it through other patterns.
- Separate Direct and Nested counts, with the shortest reference path shown for each item.
- Status filter, such as Scheduled, and an export that writes every use of the pattern, including items hidden by the current filters, with editor links for each item.
- An admin screen under Tools, backed by a REST route that requires `edit_others_posts` and checks `edit_post` on each item, so the list stays limited to content the signed-in editor can edit.
- Batched scanning (50 IDs per request, a pause after 100 requests with Continue scan), retries from the last complete page after a network failure, and partial-result warnings for incomplete scans.
- A transient cache of reference IDs, keyed by a SHA-256 digest of the content, the WordPress version, and a format version, so repeat scans skip parsing unchanged bodies.
- A local demo server that uses the WordPress JavaScript block parser on fictional newsroom fixtures and shares the plugin's browser interface.
- A ZIP packaging script for installing the plugin through the WordPress admin.
