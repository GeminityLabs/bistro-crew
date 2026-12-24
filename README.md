# bistro-crew

A small AI marketing team for [Claude Code](https://code.claude.com). It turns your product's real features into channel-ready copy and checks every claim against a feature list you have confirmed.

Sister plugin to [kitchen-crew](https://github.com/GeminityLabs/kitchen-crew), which ships the code.

> **Status:** 0.1.0 is in development and has not been released. It writes English copy for a landing page and a Facebook page post. See the [spec](docs/SPEC.md) for the roadmap.

| Agent | Role | What it does |
| --- | --- | --- |
| Main session | Coordinator | Runs the workflow, asks for your approval, writes the brief and the review. |
| `table-captain` | Strategist | Proposes 3 campaign angles from your confirmed features. |
| `story-teller` | Copywriter | Writes the copy and lists every claim in it. |
| `door-bouncer` | Fact checker | Checks each claim against `PRODUCT.md` and the code. Never edits. |
| `food-blogger` | Critic | Judges hook, clarity, specificity, voice, and CTA. Never edits. |

## Install

```
/plugin marketplace add GeminityLabs/bistro-crew
/plugin install bistro-crew@bistro-crew
```

## Set up a product

Run this at the root of the product's git repository:

```
/bistro-crew:init
```

It creates three files in `marketing/`, and never overwrites one that exists:

| File | What it holds | Who fills it in |
| --- | --- | --- |
| `PRODUCT.md` | Features, pricing, and other facts that copy may claim | Features are drafted from your code; you confirm them and add the facts |
| `ICP.md` | Your ideal customer: pains, objections, real phrases | You |
| `BRAND.md` | Voice, tone, and banned phrases | You, from a starter list |

Then:

1. Check each feature in `PRODUCT.md` and set **Confirmed** to `yes`. Unconfirmed and `planned` features are never used in copy.
2. Replace every `[..]` placeholder.

## Run a campaign

```
/bistro-crew:campaign get beta users for receipt scanning
```

1. You pick one of 3 angles.
2. You approve the brief. No copy is written before that.
3. The crew writes, checks, and revises the copy, for at most 3 rounds.
4. You get the copy and a review marked `READY` or `BLOCKED`, and decide what to publish.

Everything is saved in `marketing/campaigns/<date>-<name>/`. The plugin never publishes, commits, or pushes.

If the code contradicts `PRODUCT.md`, the campaign stops and asks you which one is right.

## Check a campaign by hand

`check-copy.mjs` runs the mechanical checks on one campaign folder: length limits, required sections, banned phrases, leftover placeholders, and claims without a confirmed ID. The campaign workflow runs it for you. From a checkout you can also run it yourself:

```
node plugins/bistro-crew/scripts/check-copy.mjs <product>/marketing/campaigns/<campaign>
```

It needs Node.js 22 or later and no packages. Limits are in [channels.json](plugins/bistro-crew/scripts/channels.json), and the file formats are in the [spec](docs/SPEC.md).

## Development

Load the plugin from a checkout:

```
claude --plugin-dir ./plugins/bistro-crew
```

Checks:

```
node --test "tests/*.test.mjs"
claude plugin validate .
claude plugin validate plugins/bistro-crew
```

## License

[MIT](LICENSE)
