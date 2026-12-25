# Changelog

All notable changes to the bistro-crew plugin.

## 0.2.0 (unreleased)

### Added

- Copy in other languages, set by a `Language` line in `BRAND.md`. Without the line, copy stays in English.
- `/bistro-crew:init <language>`, with a starter list of banned phrases for Vietnamese.
- Channels `facebook-group` and `short-video`.

### Fixed

- `check-copy.mjs` missed banned phrases and claims when accented letters were encoded differently in two files.

## 0.1.0 (unreleased)

### Added

- Plugin and marketplace manifests.
- `/bistro-crew:init`, which creates `marketing/PRODUCT.md`, `ICP.md`, and `BRAND.md`, and drafts the feature list from the code.
- `check-copy.mjs`, which checks a campaign's length limits, sections, banned phrases, placeholders, and claim IDs. Limits are in `channels.json`.
- `/bistro-crew:campaign`, which takes one goal from angles to checked copy, with your approval of the angle and the brief.
- Four agents: `table-captain`, `story-teller`, `door-bouncer`, and `food-blogger`.
- Channel guides for a landing page and a Facebook page post.
