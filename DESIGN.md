---
name: csvproj
description: A copyeditor's page for re-running one ruleset across many CSVs of CMS HTML. White paper, ink, red pencil for what changed.
colors:
  paper: '#ffffff'
  panel: '#fafafa'
  ink: '#1f2430'
  graphite: '#565d6b'
  faint: '#6b7280'
  rule: '#e6e8ec'
  rule-strong: '#cdd1d8'
  pencil: '#c0301f'
  pencil-wash: '#fdf1ef'
  insert-wash: '#eef1f6'
  amber: '#865200'
  amber-wash: '#fff6e5'
typography:
  title:
    fontFamily: "'Source Sans 3', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: '1.375rem'
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: '-0.01em'
  headline:
    fontFamily: "'Source Sans 3', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: '1.0625rem'
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "'Source Sans 3', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: '0.9375rem'
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "'Source Sans 3', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: '0.8125rem'
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: '0.02em'
  caption:
    fontFamily: "'Source Sans 3', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: '0.75rem'
    fontWeight: 400
    lineHeight: 1.35
  code:
    fontFamily: "ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, Consolas, monospace"
    fontSize: '0.8125rem'
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: '2px'
  md: '4px'
spacing:
  '1': '4px'
  '2': '8px'
  '3': '12px'
  '4': '16px'
  '5': '24px'
  '6': '32px'
  '7': '48px'
components:
  button:
    backgroundColor: '{colors.paper}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.md}'
    padding: '0 16px'
    height: '34px'
  button-hover:
    backgroundColor: '{colors.panel}'
  button-primary:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.paper}'
    rounded: '{rounded.md}'
    padding: '0 16px'
    height: '34px'
  button-quiet:
    backgroundColor: '{colors.paper}'
    textColor: '{colors.ink}'
    padding: '0 8px'
  button-small:
    typography: '{typography.label}'
    padding: '0 12px'
    height: '28px'
  button-icon:
    size: '32px'
  input:
    backgroundColor: '{colors.paper}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.md}'
    padding: '6px 12px'
    height: '34px'
  segmented-selected:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.paper}'
    typography: '{typography.label}'
    padding: '5px 12px'
  banner-error:
    backgroundColor: '{colors.amber-wash}'
    textColor: '{colors.amber}'
    rounded: '{rounded.md}'
    padding: '12px 16px'
  rail:
    backgroundColor: '{colors.panel}'
    padding: '16px 12px'
  rail-rule-selected:
    backgroundColor: '{colors.insert-wash}'
    typography: '{typography.label}'
    height: '36px'
  row-pane:
    backgroundColor: '{colors.paper}'
    padding: '0 16px'
  code-pane:
    backgroundColor: '{colors.paper}'
    typography: '{typography.code}'
    rounded: '{rounded.md}'
    padding: '12px'
---

# Design System: csvproj

## Overview

**Creative North Star: "The Proof Sheet"**

A copyeditor's page. White paper, ink type, hairline rules. What the rules took out is struck in red pencil; what they put in is underlined in ink; everything else stays quiet. The product is an Operate-mode tool for a small team that re-runs one ruleset over many CSVs of CMS/WYSIWYG HTML, so the interface is light, restrained, keyboard-friendly, and built to let the eye scan every row for the glaring problem.

The system is flat: no cards, no shadows, no tinted badges, no decorative color. Panels are separated by rules, not by surfaces. Red pencil is spent only on "something changed" (counts, struck deletions, change flags, the progress bar); amber is spent only on errors. It is recognisable with the content removed: a white sheet, hairlines, red numerals.

**Key Characteristics:**

- White paper ground, ink #1f2430, graphite for secondary text.
- One accent (pencil red) with one meaning: a change happened.
- Hairline rules and flat panels; zero elevation.
- Source Sans 3 for UI, system mono for HTML, tabular numerals throughout.
- Proof-mark devices (`.del`, `.ins`, `.count`, the deleatur glyph) carry the product's meaning instead of badges.

## Colors

A near-monochrome ink-on-paper palette with a single pencil red and a single amber.

### Primary

- **Ink** (#1f2430): body text, primary button fill, selected segmented option, focus ring, header underline rule on tables and grids.
- **Pencil Red** (#c0301f, 5.6:1 on paper): only for "a change happened". Counts, struck deletions, deleatur flag, danger-button text, progress accent.

### Neutral

- **Paper** (#ffffff): page ground and input/code-pane fill.
- **Panel** (#fafafa): the rule rail and hover fill for rows and buttons.
- **Graphite** (#565d6b, 6.9:1): secondary text, labels, breadcrumbs, hints.
- **Faint** (#6b7280, 4.8:1): disabled states and quiet zero values only.
- **Rule** (#e6e8ec): hairline row and panel dividers; pressed-button fill.
- **Rule Strong** (#cdd1d8): control borders, link underline at rest.
- **Insert Wash** (#eef1f6): background of `.ins` insertions and of the selected rule/step.
- **Pencil Wash** (#fdf1ef): reserved light tint of pencil red.

### Tertiary

- **Amber** (#865200) with **Amber Wash** (#fff6e5): errors only: invalid inputs, error text, the banner.

### Named Rules

**The One Pencil Rule.** Red appears only where a change occurred. A red element that does not mean "changed" is wrong.
**The Error Is Amber Rule.** Errors never use red; they use amber, so red keeps a single meaning.

## Typography

**UI Font:** Source Sans 3 (self-hosted variable woff2, weights 200 to 900; fallback system-ui). **Code Font:** system monospace stack. Tabular numerals are on for the whole body so counts and row numbers align.

### Hierarchy

- **Title** (600, 1.375rem, 1.2, -0.01em): page h1.
- **Headline** (600, 1.0625rem, 1.3): h2.
- **Body** (400, 0.9375rem, 1.45): default UI text, buttons, inputs.
- **Label** (600, 0.8125rem, +0.02em, graphite): h3, form labels, column heads, segmented options.
- **Caption** (400, 0.75rem): row snippets, row sub-keys.
- **Code** (0.8125rem mono, 1.5): HTML panes and mono inputs.

## Layout

App chrome is a full-height grid: top bar, then three columns, rule rail (17.5rem; 15rem under 1400px), row list (flexible), detail pane (minmax(24rem, 38%); 22rem/32% under 1400px). The detail pane is a container query: before/after panes sit side by side from 40rem. Content pages use a centered `.page` at max-width 1040px. Spacing scale is 4, 8, 12, 16, 24, 32, 48px; panel padding is 12 to 16px; row grids use a 12px gap (8px under 1400px). Row list is virtualized.

## Elevation & Depth

Flat. No drop shadows. Depth comes from 1px hairlines (Rule between rows, Ink under table/grid headers). The only box-shadow is an inset 1px ink ring marking the selected rail rule/row and an inset double ring for segmented focus.

## Shapes

Square-leaning: 4px radius on buttons, inputs, code panes, and the segmented container; 2px on focus outlines. Cards do not exist. Segmented control and rail items are clipped to rectangles split by 1px dividers.

## Components

### Buttons

Quiet utilities: paper fill, 1px Rule Strong border, 4px radius, 34px tall, 0 16px padding, 150ms ease color/border transition. Hover: Panel fill, Graphite border. Active: Rule fill. Disabled: Faint text, Rule border. **Primary** is ink-filled (hover #000), used once per view (Export CSV). **Quiet** has a transparent border. **Danger** is pencil-red text. **Small** is 28px; **icon** is 32px square. Focus: 2px ink outline, 2px offset.

### Inputs

Paper fill, 1px Rule Strong border, 4px radius, 34px tall, 6px 12px padding; hover darkens border to Graphite; focus-visible 2px ink outline; invalid border is Amber with Amber error text below.

### Segmented control

Radio group in a 1px bordered 4px-radius container with 1px dividers; selected option inverts to ink on paper; focus is an inset paper+ink double ring. Used for the All / Changed / Unchanged row filter.

### Rule rail

Panel-filled left aside; each rule is a hairline-separated row: checkbox tick, name button, right-aligned red count. Selected rule: Insert Wash plus inset 1px ink ring and 600 weight. Disabled rules fall to graphite.

### Row list and detail

Rows: row number plus key, Before (deletions struck in `.del`), After (plain text, no insertion marks), change count with the deleatur glyph. Detail pane: Before and After code panes (1px border, 4px radius) with `.ins` insertions, then a ruled step list with selected step in Insert Wash.

### Proof marks (signature)

- `.del`: pencil red, 1px line-through.
- `.ins`: ink text, 1.5px underline at 3px offset on Insert Wash; detail pane only.
- `.count`: pencil red, 600, tabular numerals.
- **Deleatur icon**: authored looped-delete SVG, flags changed rows. Icon set is single-stroke 1.5 on a 16px grid.

### Tables

`table.list`: Ink 1px rule under the header, Rule hairlines between rows, Panel hover.

## Do's and Don'ts

### Do:

- **Do** use Pencil Red (#c0301f) only for changed content: counts, deletions, change flags.
- **Do** use Amber (#865200) on Amber Wash for every error state.
- **Do** separate regions with 1px Rule hairlines and an Ink 1px rule under table and grid headers.
- **Do** keep the After column as plain text; put `.ins` underlines in the detail pane only.
- **Do** use tabular numerals for counts and row numbers.
- **Do** keep one Primary button per view and a 2px ink focus-visible outline everywhere.

### Don't:

- **Don't** add cards, drop shadows, or pastel tinted badges.
- **Don't** use red for errors or decoration, or amber for changes.
- **Don't** use color alone for a change: pair it with strike, underline, or the deleatur glyph.
- **Don't** go above 4px radius.
- **Don't** underline insertions in the overview rows; renames like b to strong would bury real problems.
