---
version: 1
slug: "src-routes-projects-id-page-svelte"
primary_target: "src/routes/projects/[id]/+page.svelte"
related_targets: ["src/routes/+page.svelte","src/routes/rules/+page.svelte","src/routes/projects/new/+page.svelte"]
---

# Surface brief: csvproj app (Projects, Import, Rules, Project view)

Mode: Operate. Audience: a small team that re-runs the same ruleset across many CSVs of CMS/WYSIWYG HTML; desktop browser, keyboard-friendly. Job: import, glance across ALL rows for glaring problems, tune rules while watching diffs, export. Constraints: light and simple; not decorative or themed; not a generic SaaS dashboard; neither too dense nor too sparse. Chosen: "Proof marks" (IMPECCABLE'S PICK), code-led, sketch at .impeccable/mocks/decision/model-pick.html.

## Direction contract

THESIS: A copyeditor's page. What the rules took out is struck in red pencil, what they put in is underlined in ink, and everything else is quiet. It refuses the category default of a pastel SaaS dashboard with cards and tinted badges.

OWN-WORLD: White paper ground, ink #1f2430, graphite for secondary text, one pencil red (#c8352b) used only for "a change happened" (counts, struck deletions, change flags); amber only for errors. Hairline rules, no cards, no shadows, flat panels split by rules. Source Sans 3 for UI, system mono for HTML. Proof-mark glyph (an authored deleatur SVG) flags changed rows. Recognisable with content removed: white sheet, hairlines, red numerals.

STORY: Import a CSV, see at once how many rows changed and which rules did it, scroll every row with the old HTML struck and the new one beside it, open any row for the full diff and a step-through, adjust rule toggles, export a CSV with the clean column beside the original.

FIRST VIEWPORT: Project view: top bar with breadcrumb and Export; left rail of rules (toggle, name, right-aligned red count); centre virtual list of every row (row number, key, before with struck deletions, after as plain clean text, change count; insertion underlines live in the detail pane only, because renames like b to strong would underline nearly every row and bury real problems) with All/Changed/Unchanged filter; right detail pane with before/after panes and a step list. Primary action: Export CSV, top right.

FORM: Proof marks, ordered-list position 1 (top-ranked, picked by the user over the assigned Drafting Sheet), seed: b77efecb545cb534.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
