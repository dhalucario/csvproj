# slopops — spec (draft 6)

Rule-based cleanup of "dirty" HTML (primarily CMS/WYSIWYG output) stored in CSV files.

## Stack

- SvelteKit (Svelte 5 + Vite) with TypeScript, scaffolded with `sv create`; `adapter-node`. Server routes (`src/routes/api/...`) replace a separate Node server and only do storage (JSON files on disk). No cleaning logic on the server.
- Rule engine = pure TS module in `src/lib/engine`, runs **in the browser** (CSVs ≤ ~10k rows). It needs a DOM (`createCleaner(document)`), and Web Workers have none, so it runs on the main thread in async chunks that yield to the UI. (A worker would need a pure-JS DOM + XPath implementation; not worth it at this size.)
- Vitest + jsdom for engine tests.

## Concepts

- **Input is always an HTML fragment** (never a full document), so parse with a fragment context (`<template>` / body context).
- **Rule** (global): `id`, `name`, `description`, `selectorType` (`xpath` | `css`, default `xpath`), `selector` (default `//*` or `*`), optional `conditions`, `action` + params. Lives in a global library; has a global position in the order.
- **Default rules**: `rules.json` is seeded on first run with default rules, including safety rules that remove `<script>`, `<style>` and `<iframe>`/`<object>`/`<embed>` elements and strip `on*` event-handler attributes and `javascript:` URLs. They are ordinary rules (editable, can be disabled per project) and are enabled by default in new projects.
- **Project**: created by importing a CSV. Holds the original CSV data, the chosen HTML columns, and a set of enabled rule ids (all rules are enabled or disabled per project; order is global).
- **Run**: for each row and each HTML column, run enabled rules in global order on a parsed fragment and serialize back.

## Rules

### Targeting

Each rule picks its selector language. **XPath 1.0** (default) or **CSS** (`querySelectorAll`, e.g. `p.lead, div > span`). XPath examples: `//p`, `//a[@href]`, `//*[name()='o:p']`, `//p[contains(concat(' ', normalize-space(@class), ' '), ' lead ')]`. Non-element results are ignored; `<html>`/`<head>`/`<body>` are never targets. Fragments are parsed in `<body>` context.

### Conditions (all optional, ANDed; each can be negated)

- attribute exists (name supports `*` globs, e.g. `*` = any attribute) with optional value match (equals / contains / regex); negate = "lacks"
- text matches (substring / regex)
- is empty (no text, no media children; treats `&nbsp;`/whitespace as empty)
- has inline style property (name glob, optional value)
- CSS selector tested against the element itself, an ancestor, or a descendant
- XPath evaluated from the element (e.g. `ancestor::blockquote`, `preceding-sibling::h2`); true if it selects ≥1 element

### Actions (initial set)

1. Remove element (with children)
2. Unwrap element (keep children)
3. Rename tag (`b`→`strong`, `div`→`p`, ...)
4. Strip attributes (all, or named list / glob such as `data-*`)
5. Remove inline-style properties (named list, or all)
   - Remove class tokens (globs, e.g. `Mso*`; list or all-except), dropping `class` when empty
6. Replace text (plain or regex, within text nodes only)
7. Normalize whitespace and `&nbsp;`
8. Merge adjacent identical siblings (e.g. consecutive `<strong>`)
9. Remove empty elements (shorthand for conditions + remove)

(Raw-string regex rule on serialized HTML as an escape hatch: not in v1.)

## Engine API (`src/lib/engine`)

- `createCleaner(document)` → `{ run(html, rules, { trace? }), validateRule(rule) }`.
- `run` returns `{ html, changed, steps[] }`; each step has `{ ruleId, matched, changed, error?, html? }`. `matched` = elements selected by XPath + conditions; `changed` = elements/text nodes actually modified. `html` per step only with `trace` (for step-through).
- A broken rule (bad XPath/regex/tag) yields a step `error` and is skipped; the run continues.
- Rules compile once (cached per rule object); each cell is parsed once, all rules run on the same DOM, serialized once.
- `defaultRules` = the seed set (safety first, then WYSIWYG cleanup).

## Storage (JSON on disk)

```
data/                       # override with CSVPROJ_DATA_DIR; git-ignored
  rules.json                # ordered array of rules (global); seeded with defaultRules on first use
  defaults-seen.json        # ids of default rules this library has already been offered
  projects/<id>/
    project.json            # { id, name, createdAt, updatedAt, csv:{delimiter,headers,rowCount}, htmlColumns, disabledRuleIds }
    source.csv              # original, stored verbatim, never modified
```

- **Rules are enabled unless listed in the project's `disabledRuleIds`** (changed from `enabledRuleIds`): a newly created rule is on in every project, and deleting a rule needs no project cleanup.
- Project ids are `<slug>-<6 hex>`; ids are validated against `^[a-z0-9][a-z0-9-]*$` so they can never escape the data dir.
- Writes are atomic (temp file + rename); rule/project updates are serialized in-process.
- **Default-rule migration** (`hooks.server.ts` `init`, on server start): default rules shipped after the library was created are added once, next to their neighbours in the default order. `defaults-seen.json` stops a default the team deleted from coming back. A library with no such file counts the defaults it holds as seen. Reset to defaults records everything as seen.
- Cleaned output is generated on export, not stored.

## HTTP API (`src/routes/api`, JSON; errors are `{ "error": "..." }` with 400/404/409)

| Method & path                  | Body                                        | Result                                       |
| ------------------------------ | ------------------------------------------- | -------------------------------------------- |
| `GET /api/rules`               |                                             | all rules, in execution order                |
| `POST /api/rules`              | rule (`id` optional)                        | 201 + saved rule; appended at the end        |
| `GET /api/rules/:id`           |                                             | rule                                         |
| `PUT /api/rules/:id`           | rule                                        | replaces the rule in place (URL id wins)     |
| `DELETE /api/rules/:id`        |                                             | 204                                          |
| `PUT /api/rules/order`         | `{ ids: [...] }`                            | new order; must list every rule exactly once |
| `POST /api/rules/reset`        |                                             | replaces the library with the defaults       |
| `GET /api/projects`            |                                             | projects, most recently updated first        |
| `POST /api/projects`           | `{ name, csv, htmlColumns, delimiter? }`    | 201 + project; `csv` is the raw text         |
| `GET /api/projects/:id`        |                                             | project                                      |
| `PATCH /api/projects/:id`      | `{ name?, htmlColumns?, disabledRuleIds? }` | updated project                              |
| `DELETE /api/projects/:id`     |                                             | 204                                          |
| `GET /api/projects/:id/source` |                                             | original CSV (`text/csv`)                    |

- Rules are validated structurally on save (`parseRule`, unknown properties dropped). XPath/CSS/regex syntax is checked client-side by the engine's `validateRule`; broken rules still run and just report a per-step error.
- Production: `npm start` sets `BODY_SIZE_LIMIT=200M` (adapter-node's default 512 KB would reject real CSV imports).

## Import

- Upload CSV, parse (delimiter/encoding/quote auto-detect, overridable), show headers + sample rows.
- User ticks which columns contain HTML. Other columns pass through untouched.

## Export

- Cleaned CSV: same columns and row order, original HTML columns kept, plus a cleaned column alongside each (e.g. `body` → `body_clean`).

## UI

Light, plain "proof marks" look (see `DESIGN.md`, `PRODUCT.md`): white page, hairlines, no cards. One pencil red marks only "a change happened"; amber marks errors. Desktop, keyboard-operable.

- **Projects** (`/`): table of projects (rows, HTML columns, rules off, updated), Open / delete (inline confirm), empty state.
- **Import** (`/projects/new`): pick or drop a CSV, name the project, tick HTML columns (auto-ticked when most sampled cells look like HTML).
- **Rules** (`/rules`): ordered library (up/down reorder, optimistic with rollback), create/edit/delete, reset to defaults. The editor has name, XPath/CSS selector, conditions, action parameters, and a "Try it" sample panel with live result. Errors appear once the person starts typing.
- **Project view** (`/projects/[id]`):
  - Rule rail: enable/disable per project, per-rule change counts (all rows), click a rule to filter rows to those it touched. Toggles persist as `disabledRuleIds`.
  - Row overview: virtual list of all rows (Before with struck deletions, After as plain clean text, change count), filter All / Changed / Unchanged. Changing a filter returns to the first row.
  - Detail pane: before/after of the selected cell (insertions underlined), column switch, **step-through** per rule or all changes together.
  - Export CSV (original columns kept, `<col>_clean` beside each HTML column).
  - Cleaning runs on the main thread in 12 ms slices (about 0.4 s for 1,800 rows x 2 columns x 13 rules).
- Keyboard: arrow/Page/Home/End in the row list, "Skip to rows" link, visible focus everywhere.

## Non-goals (v1)

- Per-project rule order or parameter overrides.
- Rule library import/export.
- Fetching HTML from URLs.
- Rendered (visual) preview, multi-user, auth.

## Decisions log

- CSVs ≤ ~10k rows → browser-side processing, main thread in chunks (no DOM in workers).
- Rules choose between XPath and CSS selectors per rule (default XPath). Conditions offer both too.
- Safety stripping ships as default (editable) rules, not hard-coded.
- Cells are always fragments.
- Rules stay local: no import/export of the rule library for now (`rules.json` on disk only).

## Open questions

- None currently.
