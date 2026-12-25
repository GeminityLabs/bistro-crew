# SPEC.md: `bistro-crew` v0.2

## 1. Overview

`bistro-crew` is a Claude Code plugin that turns a product's real features into channel-ready marketing copy. It is the sister plugin to `kitchen-crew`: that one ships the code, this one runs the front of house.

- **Repository:** `GeminityLabs/bistro-crew`
- **Runtime:** Claude Code plugin, usable in any product repo
- **Language:** English by default, or the language set in `BRAND.md`. Section headings and table columns are always in English.
- **Core rule:** zero fabricated features. Every factual claim in the copy traces to a confirmed entry in the product's context files.

### In scope for v0.2

- Two skills: `init` and `campaign`
- Four roles: strategist, copywriter, brand and fact checker, critic
- Four channels: landing page, Facebook page post, Facebook group post, and short video script

### Non-goals

- Publishing, scheduling, or sending anything
- Generating images, video, or page code; the output is Markdown copy
- Analytics or performance tracking

## 2. Roles

The main session coordinates. It runs the steps, talks to the user, and writes the brief and review files. Subagents do one job each and report back; they never ask the user for approval.

| Agent | Role | Tools | Responsibility |
| :--- | :--- | :--- | :--- |
| `table-captain` | Strategist | Read, Grep, Glob | Reads the context files and codebase, returns 3 campaign angles |
| `story-teller` | Copywriter | Read, Grep, Glob, Write, Edit | Writes the channel copy and the claims table from the approved brief |
| `door-bouncer` | Brand and fact checker | Read, Grep, Glob | Verifies every claim and checks tone against `BRAND.md` |
| `food-blogger` | Critic | Read, Grep, Glob | Judges hook, clarity, specificity, and CTA |

`door-bouncer` and `food-blogger` report problems and never edit copy.

Mechanical rules (length, banned phrases, required sections) belong to a script, `check-copy.mjs`, not to an agent. See section 7.

## 3. Context files

These live in `marketing/` at the root of the product repo. `init` drafts them and the user confirms them.

### `PRODUCT.md`: the authority on what can be claimed

One entry per feature:

| ID | Feature | Status | Evidence | Confirmed |
| :--- | :--- | :--- | :--- | :--- |
| F1 | Works offline and syncs later | live | `src/sync/queue.ts` | yes |

- **Status** is `live`, `beta`, or `planned`. When `init` cannot tell, it writes `planned`, which blocks the claim until the user corrects it.
- **Confirmed** is `yes` only after the user has checked the row. `init` always writes `no`.
- A separate **Facts** table holds pricing, offers, metrics, testimonials, and competitor comparisons, with IDs `X1`, `X2`, and so on. It uses the same Confirmed column, and its Source must come from the user. Agents never infer these.

Code alone does not authorize a claim, because a feature can exist in the repo and still be unfinished, behind a flag, or limited to a paid plan.

### `ICP.md`: who it is for

Audience, situation, pains, current alternatives, objections, and real user phrases with an ID (`Q1`, `Q2`, and so on) and a source. Agents may quote only phrases listed here.

### `BRAND.md`: how it sounds

The copy language on a `- **Language:** English` line, voice, tone, examples of good and bad copy, and a `## Banned phrases` section with one phrase per bullet. The script reads that section.

## 4. `/bistro-crew:init [language]`

1. Confirm the current directory is the root of a git repo. If not, stop.
2. Copy the templates to `marketing/`. Never overwrite an existing file; report it as skipped. With a language other than English, set it in `BRAND.md` and use that language's banned phrases if the plugin has a list.
3. Draft `PRODUCT.md` features from the README, docs, and code, each with evidence and `Confirmed: no`.
4. Leave `[..]` placeholders in anything that cannot be detected, including all of the Facts table.
5. List what the user must confirm or fill in. Do not commit.

## 5. `/bistro-crew:campaign <goal>`

### Step 0. Prepare

Stop and list what is missing if a context file does not exist, still has `[..]` placeholders, or if `PRODUCT.md` has no confirmed `live` or `beta` feature. If no goal was given, ask for one.

### Step 1. Angles

`table-captain` returns 3 distinct angles. Each has a target reader, a pain point from `ICP.md`, a core message, and the feature IDs that support it.

**Approval point 1:** the user picks, edits, or rejects the angles.

### Step 2. Brief

The main session writes `brief.md` with these fields: goal, audience, pain point, angle, supporting feature and fact IDs, offer, CTA with its destination, channels, and exclusions. The channels go on one line the script can read: `- **Channels:** landing-page, facebook-post`.

The brief contains no product fact that is missing from the context files. If the user mentions a new one in chat, they add it to `PRODUCT.md` first or it is left out.

**Approval point 2:** the user approves the brief. No copy is written before this.

### Step 3. Write

`story-teller` writes one file per channel, following the brief, `BRAND.md`, and the channel's rules, and records every factual claim in `claims.md`.

### Step 4. Check

1. The main session runs `check-copy.mjs`. On failure, send the output to `story-teller` and rerun.
2. `door-bouncer` verifies claims and tone, and returns PASS or FAIL.

On FAIL, return the findings to `story-teller` and repeat this step.

### Step 5. Critique

`food-blogger` returns PASS or FAIL. On FAIL, `story-teller` revises and the workflow returns to step 4, because edited copy needs its facts checked again.

### Step 6. Summary

The main session writes `review.md` and reports the files, verdicts, number of rounds, and anything unverified.

**Approval point 3:** the user decides what to publish.

### Round limit

The first draft is round 1, and each revision by `story-teller` starts a new round, whichever check caused it. If round 3 still fails, stop, write `review.md` with the verdict `BLOCKED` and the open findings, and ask the user how to proceed.

### Rules

- Never commit, push, publish, or send.
- Never change `PRODUCT.md`, `ICP.md`, or `BRAND.md` during a campaign. Report suggested changes to the user.

## 6. Output

```text
marketing/
├── PRODUCT.md
├── ICP.md
├── BRAND.md
└── campaigns/
    └── <YYYY-MM-DD>-<slug>/
        ├── brief.md
        ├── landing-page.md
        ├── facebook-post.md
        ├── claims.md
        └── review.md
```

If the campaign folder already exists, ask before reusing it.

### Channel files

An optional `# Title`, then one `## ` heading per required section, named as in section 8. The script rejects text outside those sections, so nothing goes unchecked.

### `claims.md`

| Channel file | Exact text | ID |
| :--- | :--- | :--- |
| `landing-page.md` | "Keep working when the train loses signal" | F1 |

A **claim** is any statement a reader could check: what the product does, how fast, for whom, at what price, or compared with what. If a claim rests on several entries, list the IDs separated by commas. Opinion and descriptions of the reader's problem are not claims, unless they include a number or attribute something to a real person.

## 7. Quality gates

### `check-copy.mjs`: mechanical

Takes a campaign folder, uses only Node built-ins, prints one line per problem, and exits 1 if it finds any (2 for wrong usage). It checks that:

- Every channel listed in the brief has a file, with its required sections and no others
- No channel file exists that the brief does not list
- Text is within the channel's length limits
- No banned phrase from `BRAND.md` appears (case-insensitive, whole phrase)
- No `[..]` placeholders remain
- Every "Exact text" in `claims.md` appears in the named file
- Every ID exists: `F` and `X` in `PRODUCT.md`, `Q` in `ICP.md`
- Every `F` and `X` ID is confirmed, and every feature is `live` or `beta`

Length counts visible characters: Markdown emphasis and headings are left out, and an emoji counts as one. Text is compared in Unicode NFC, so accented letters match however they were typed. Anything the script cannot read, such as a missing table, is a failure and not a pass.

### `door-bouncer`: facts and tone

FAIL if any of these is true:

- The copy contains a claim that is missing from `claims.md`, unless it only repeats a listed claim in other words
- A claim says more than its `PRODUCT.md` entry supports
- A `beta` feature is presented as generally available
- The evidence file is missing or contradicts the entry; this goes to the user, since the context file may be out of date
- A testimonial, user quote, or metric is not in the context files
- The tone breaks a specific rule in `BRAND.md`

### `food-blogger`: quality

Each criterion is PASS or FAIL. There is no numeric score, because model-assigned scores drift between runs.

| Criterion | Passes when |
| :--- | :--- |
| Hook | The opening names a specific problem or outcome for this reader |
| Clarity | A first-time reader can say what the product does and who it is for |
| Specificity | No sentence would fit a competitor's product unchanged |
| Natural voice | No filler, stacked adjectives, or stock AI phrasing, and nothing that reads like a translation |
| CTA | There is one clear action, and it matches the brief |

Any FAIL fails the review. Each finding quotes the text, names the criterion, and says what to change. Suggested fixes must not introduce new claims.

## 8. Channels

Each channel is a reference file that `story-teller` reads. Its limits also live in `channels.json`, which the script reads, so numbers are defined once.

| Channel | Required sections | Limits |
| :--- | :--- | :--- |
| Landing page | Headline, Subheadline, Problem, Benefits, How it works, FAQ, CTA | Headline 70 characters, subheadline 160, 3 to 5 benefits |
| Facebook post | Hook, Body, CTA | Hook 125 characters, whole post 500 |
| Facebook group post | Hook, Body, CTA | Hook 125 characters, whole post 900 |
| Short video | Hook, Shot list, Voiceover, On-screen text, Caption | Hook 100 characters, voiceover 450, caption 200, 3 to 6 shots and on-screen lines |

These are editorial limits chosen for readability, not platform maximums. The voiceover limit is an estimate for a 20 to 30 second video.

A group post is written by the maker to peers, so it must say who is writing. One video script serves TikTok, Reels, and Shorts; filming and editing stay with the user.

## 9. Repository structure

```text
bistro-crew/
├── .claude-plugin/
│   └── marketplace.json
├── plugins/bistro-crew/
│   ├── .claude-plugin/
│   │   └── plugin.json
│   ├── agents/
│   │   ├── table-captain.md
│   │   ├── story-teller.md
│   │   ├── door-bouncer.md
│   │   └── food-blogger.md
│   ├── skills/
│   │   ├── init/
│   │   │   ├── SKILL.md
│   │   │   ├── templates/          # PRODUCT.md, ICP.md, BRAND.md
│   │   │   └── banned-phrases/     # One starter list per language, such as vietnamese.md
│   │   └── campaign/
│   │       ├── SKILL.md
│   │       └── channels/           # One guide per channel
│   └── scripts/
│       ├── check-copy.mjs
│       └── channels.json
├── tests/
│   ├── check-copy.test.mjs
│   └── fixtures/                   # Sample product repo and campaigns
├── docs/
│   └── SPEC.md
├── CHANGELOG.md
├── LICENSE
└── README.md
```

Both skills set `disable-model-invocation: true`, so they run only when the user calls them.

## 10. Acceptance criteria

### Automated

1. `claude plugin validate` passes.
2. `check-copy.mjs` passes a valid fixture campaign.
3. It fails, naming the problem, for each of: text over a limit, a banned phrase, a missing section, a leftover placeholder, claim text not found in the copy, an unknown ID, an unconfirmed ID, and a `planned` feature.
4. It runs on Windows and macOS, including with CRLF files and paths containing spaces.

### Manual, on the fixture product

5. `init` creates the three context files, marks every feature `Confirmed: no`, and leaves existing files unchanged.
6. `campaign` stops at step 0 when the context files are incomplete.
7. No copy is written before the brief is approved.
8. A fake feature planted in the copy but left out of `claims.md` is rejected by `door-bouncer` in 5 of 5 runs.
9. A `beta` feature described as generally available is rejected.
10. A campaign that keeps failing stops after round 3 with the verdict `BLOCKED`.
11. A full run changes nothing outside its own campaign folder.

## 11. Build order

1. Plugin skeleton, templates, and `init`
2. `check-copy.mjs`, `channels.json`, and tests
3. Agents, channel files, and `campaign`
4. Fixture runs for the manual criteria, then a real campaign on one product

## 12. Roadmap

Each channel has its own job, so later versions add workflows, not just formats.

| Version | Channel | Job | Source of truth |
| :--- | :--- | :--- | :--- |
| v0.1 | Landing page, Facebook page | Present the product | `PRODUCT.md` |
| v0.2 | Short video, Facebook group | Show one pain and its fix; ask peers to try it | `PRODUCT.md`, plus what can be shown on screen |
| v0.3 | LinkedIn, personal profile | Tell build stories | Git history, PRs, specs, and the author's own answers |

### v0.3: `/bistro-crew:story`

A separate skill, because a build story is first-person and is not a list of product claims.

1. Find story candidates in the repo's history and let the author pick one.
2. Ask 3 or 4 questions about why it happened and what they learned.
3. Write only from the repo and those answers. Never invent struggles, feelings, or lessons.
4. Ask the author to confirm any interpretation that is not in their answers.

It adds a `VOICE.md` context file for the author's personal voice.

### Unscheduled

- Outreach messages and other social platforms
- Banned phrase lists for more languages
- Drafting a campaign from a release or changelog
