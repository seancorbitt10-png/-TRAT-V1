# $TRAT design

The look, layout and color scheme of the app. Data is not part of this file: businesses come from `src/data/businesses/`, and every number on screen is labeled as demo data or comes from the user.

## Color
Black and gold, taken from the logo (a gold slanted "$" on black). Tokens live in `src/index.css`.

| Token | Dark | Use |
|---|---|---|
| `--bg` | `#050404` | Page ground behind the map |
| `--fg` | `#f4ebda` | Warm off-white text |
| `--muted` / `--faint` | `#a89f8e` / `#6f675a` | Secondary text, axis labels |
| `--gold` / `--gold-2` | `#f3d295` / `#e5bc75` | Sampled from the logo file: top and bottom of its gradient. Accents, active nav icon, chart, primary buttons |
| `--chart` | `#f4dba2` | Chart line |
| `--pos` / `--neg` | `#7fd3a0` / `#f08a72` | Gains and losses only. Never used as the accent |

The light theme keeps the same roles with a deeper gold (`#86601c` for gold text, `#a87a26` for gold buttons with dark text) so text stays readable. `node scripts/test-contrast.mjs --table` checks every colour pair in both themes against WCAG 2.2.

`.gold-text` paints text with the gold gradient (the TRAT wordmark, the name in the greeting).

## Type
Lexend (variable, bundled with `@fontsource-variable/lexend`). Headings 600 to 700, body 350, numbers tabular.

## Glass panels
Every box is `.glass`: dark translucent fill, 26px backdrop blur, a 1.5px rim that is bright gold-white at the top-left and bottom-right and fades between, a soft sheen from the top-left, and a deep drop shadow. Inner cards use `.tile`; the selected nav item and pressed toggles use `.pill-on` / `.chip[aria-pressed=true]`.

## Layout
- Sidebar (248px glass): logo, nav (Dashboard, Agents, Businesses, Automation, Results, Content, Analytics, Finance, Settings), profile at the bottom. Below 1024px it becomes a slide-in menu.
- Main column: page header panel, page content, and the agent message bar pinned at the bottom.
- Dashboard: greeting header with the date, then the performance panel (Line / Candles / Bar, ranges 1D to All, big total, change vs the previous period, chart), then the business ticker.

## Background
`src/assets/bg.webp` is a topographic map. `TopoBackground.tsx` draws it on a canvas and finds the separate layers between contour lines. The layer under the cursor rises about 8px, gets a soft shadow below it, and its lines turn faintly gold; it settles back when the cursor leaves. Dense or very large areas lift a local patch instead.

## Logo
`src/assets/logo.webp` is the gold "$" on black. `Logo.tsx` removes the black square and crops to the glyph at runtime, then shows the mark followed by "TRAT" in gold. The card uses a dark version of the same mark.

## Motion
- Business ticker (`BusinessStrip.tsx`): flows right to left at 45px per second without stopping. Clicking a card charts that business alone; "All businesses" goes back to the combined view.
- Gold business card (`GoldCard.tsx`, Finance): tilts toward the cursor with a moving sheen and flips on click.
- All motion turns off for people who ask for reduced motion: the ticker becomes a scrollable row and the background stays flat.
