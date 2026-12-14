# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A small team (the author plus a few teammates) who migrate or maintain content that lives in CSV exports from CMSs. They have CSV files whose HTML columns are full of WYSIWYG/Word-paste debris (inline styles, `Mso*` classes, `&nbsp;` abuse, empty paragraphs, redundant wrappers) and need to clean them up repeatably. Teammates should be able to read and reuse the rules without the author explaining them.

## Product Purpose

Turn dirty HTML in CSV files into clean HTML using a library of explicit, reviewable rules. Importing a CSV creates a project; rules are global and enabled or disabled per project. Success is a cleaned CSV that can be re-imported into a CMS without surprises, and confidence about exactly what each rule changed across thousands of rows.

## Positioning

Rules are structured data (selector + conditions + action), not scripts or one-off regexes: every rule is inspectable, reorderable, testable on real rows, and shows how many elements it touched. The cleaned output keeps the original column beside it so nothing is lost.

## Operating Context

Runs locally in a desktop browser against JSON files on disk (a small Node server does storage only). The cleaning engine runs in the browser. CSVs are up to about 10,000 rows. Input cells are always HTML fragments. Output goes back into a CMS via CSV re-import.

## Capabilities and Constraints

- Import a CSV, pick which columns hold HTML; other columns pass through untouched.
- Global ordered rule library; per-project enable/disable only (no per-project order or parameter overrides).
- Rules choose XPath 1.0 or CSS selectors, optional conditions, and one action (remove, unwrap, rename, strip attributes, remove style properties, remove classes, replace text, normalize whitespace, merge adjacent, remove empty).
- Per project: per-rule match counts over all rows, a row browser, side-by-side source diff, and step-through of intermediate output per rule.
- Export a cleaned CSV that keeps each original HTML column and adds a cleaned column beside it (e.g. `body` and `body_clean`).
- No rule import/export, no URL fetching, no rendered visual preview in v1.
- Terminology: rule, ruleset (the global library), project, HTML column, step, match.

## Evidence on Hand

Engine, storage API and spec exist: `docs/SPEC.md`, `src/lib/engine`, `src/routes/api`. No real sample CSVs have been provided yet; do not fabricate data in the UI beyond clearly labeled empty states.

## Product Principles

- Show the effect before trusting it: every rule change is visible as a diff and as a count.
- Rules are data a teammate can read: names and descriptions in plain language, selectors visible, nothing hidden.
- Never destroy the original: source CSV is immutable and the original column is kept alongside the cleaned one.
- Safe by default: scripts, embeds and event handlers are removed by seeded rules; broken rules report errors instead of silently doing nothing.
- Built for large, repetitive work: fast on 10k rows, keyboard-driven, no ceremony.

## Accessibility & Inclusion

Desktop browser, fully keyboard operable, sufficient contrast and visible focus; no mobile layout required.
