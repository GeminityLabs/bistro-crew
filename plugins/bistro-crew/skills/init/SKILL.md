---
name: init
description: Set up bistro-crew in the current product repository - creates marketing/PRODUCT.md, ICP.md, and BRAND.md, and drafts the feature list from the code.
argument-hint: "[language]"
disable-model-invocation: true
---

# Set up bistro-crew in this repository

Copy language: $ARGUMENTS (English if empty)

The templates are in `${CLAUDE_PLUGIN_ROOT}/skills/init/templates/`.

## Steps

1. **Check the location.** Run `git rev-parse --show-prefix`. If it fails, or prints anything, this is not the root of a git repository: stop and tell the user.

2. **Check for existing files.** Look for `marketing/PRODUCT.md`, `marketing/ICP.md`, and `marketing/BRAND.md`. Never change one that already exists; report it as skipped. If all three exist, stop here.

3. **Create the missing files.** Read each template and write it to `marketing/`, keeping its headings, tables, and guidance text. If you create `BRAND.md` and a language other than English was given, write its English name on the `Language` line, such as `Vietnamese`. If `${CLAUDE_PLUGIN_ROOT}/skills/init/banned-phrases/<language in lower case>.md` exists, replace the starter list under Banned phrases with its bullets; otherwise keep the starter list and tell the user to replace it.

4. **Draft the features**, only if you created `PRODUCT.md`. Read the README, docs, and code, but never `.env` files or credentials. Then fill in:
   - **Name, description, and link**, if the repo states them.
   - **Features table**, one row per feature, with IDs `F1`, `F2`, and so on. List what a customer would notice, not internals such as refactors or infrastructure.
     - **Feature:** what it does in plain words. No benefits, adjectives, or speed claims.
     - **Status:** `live` only if users can reach it with no flag or unfinished step. `beta` if the repo says so. Otherwise `planned`. If you have any doubt to report about a feature, such as a missing function or screen, write `planned`, not `live`; the user can raise it.
     - **Evidence:** repo-relative paths to the code behind it. A README sentence with no code behind it is not enough for `live`.
     - **Confirmed:** always `no`. Only the user changes this.

5. **Leave the rest for the user.** Keep the `[..]` placeholders in the Facts table, `ICP.md`, and `BRAND.md`, and anywhere you could not find an answer. Never guess at customers, prices, metrics, or quotes. If the repo mentions a price, metric, or testimonial, point it out in the report instead of adding it.

6. **Report**, briefly:
   - Files created and skipped.
   - Features drafted, with the ones whose status you were unsure about and why.
   - What the user does next: check each feature row and set Confirmed to `yes`, then replace every `[..]`.

Do not commit.
