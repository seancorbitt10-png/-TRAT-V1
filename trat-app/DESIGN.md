# $TRAT design

Two main colors and one accent, taken from what the product is: a business you own, on paper, with an AI working behind it. The references are engraved certificates and bank notes: deep green, warm paper, fine line work, wide confident type.

## Color
Tokens live in `src/index.css`. Pages use the tokens, never a hex value.

| Token | Paper side | Pine side | Use |
|---|---|---|---|
| `--bg` | `#f4f0e6` | `#0b2a22` | page ground |
| `--surface` | `#fffdf8` | a lighter pine | panels |
| `--fg` | `#0b2a22` | `#f4f0e6` | text, and fills for a chosen tab or a done step |
| accent | `#ffb81c` | `#ffb81c` | see below |

**Pine** and **paper** are the two mains, and they swap roles: the light theme is paper with a pine menu and a pine chart, the dark theme is pine throughout. Public pages are pine with one paper sheet.

**Marigold** is the accent, and it means one thing: look here. It is only used for the button to press next (one to a section), the chart line, the current tab's marker, and tags for something that waits for the person. Never for decoration, headings or borders. A screen where nothing waits has almost none.

Green and red for gains and losses are kept for states and never used as an accent. `node scripts/test-contrast.mjs --table` checks every color pair in both themes.

## Type
Archivo, one variable font, bundled. Headings and figures use its wide cut (`font-stretch` 112 to 118%), text the normal one. Figures that line up use tabular numbers. Headings are in sentence case.

## Line work
`Rosette.tsx` draws a guilloché, the engraved pattern on certificates, from a business's id, so every business has its own. It sits at the corner of a business's card and behind public pages, always faint, never behind text that matters.

## Parts
`.panel` (a section), `.cert` (a certificate: double border, for things you own or can buy), `.tile`, `.seg` (choose one), `.tag`, `.btn` with `-primary`, `-quiet`, `-danger`, `-lg`. In React: `PageHead`, `Panel`, `Empty`, `Notice`, `Loading`, `SwitchRow` in `src/components/ui.tsx`; `PublicShell` and `Sheet` for pages without a sign-in.

## Layout
- Desktop: a pine menu on the left, one column of panels, the agent's message bar at the bottom once a business runs.
- Phone: a pine top bar and five tabs at the bottom. Everything works at 390 pixels wide with no sideways scrolling.
- Home: the numbers and chart first, then what needs the person, then their businesses.

## Every screen has four states
Loading (grey bars in the shape of what comes), empty (what will be here and the one thing to do), error (what happened, that nothing was lost, and a way to try again), and not set up yet (what is missing and who adds it). The chart shows only what really happened and never sample numbers.

## Words
"Users" pay $TRAT. "Shop owners" are the people users sell to. Plain words, no income claims anywhere.

## Logo
`src/assets/logo.webp` is the gold "$". `Logo.tsx` cuts it out and sets TRAT beside it, unchanged from the first version. `public/logo-email.png` is the same mark on pine, for emails.

## Emails
`supabase/emails/*.html`: a pine header with the logo, a paper sheet, one marigold button.
