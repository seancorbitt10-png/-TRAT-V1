# $TRAT design

Black and white, with one purple. The look comes from Sean's picture of the dashboard (Dec 25, 2026) and every measure in the code was taken from it at 1670 by 941: panels, type, bars, cards, chart and icons. When something new is added, it should look as if it had been in that picture. There is one look, dark. What a user can change is only what lies behind the panels (Settings, Look): see Background.

## Color
Tokens live in `src/index.css`. Pages use the tokens.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#000000` | the ground, with faint map lines on it (`src/assets/contours.svg`) |
| `--surface`, `--surface-2`, `--pop` | near black | glass panels, bars, pop-ups |
| `--fg`, `--muted`, `--faint` | white to grey | text |
| `--edge`, `--edge-soft`, `--edge-faint` | grey | the thin outline of panels, cards, bars |
| `--purple` | `#8336f8` | the "$", the name in the greeting, up arrows. Large things only |
| `--purple-text` | `#a34fff` | purple words and amounts at text size |
| `--chart` | `#ab50f9` | the chart line |
| `--accent-solid` | `#4f18bf` | what is on, and the button to press |
| `--neg` | `#ff8f8f` | something failed. Never for a number that went down: that is white |

**Purple means one of three things:** this is on, press this, or this went up. Everything else is black, white or grey. `node scripts/test-contrast.mjs --table` checks the pairs.

## Type
Google Sans Flex, one variable font, bundled (free license). Weights 430 for text, 650 to 740 for headings, 730 to 780 for amounts, set a little tight. Headings are in sentence case; the dashboard's own title and greeting keep the picture's capitals.

## Logo
`Logo.tsx` holds the "$" as four clean shapes traced from Sean's file (`MARK`) and TRAT as one shape, so it is sharp at any size and needs no second font. `public/icon-512.png`, `apple-touch-icon.png` and `favicon.png` are the "$" on black in the purple of Sean's file (`#6903e8`; the small one is lighter so it reads in a browser tab). `public/logo-email.png` is the lockup for emails.

## Parts
- `.panel` a section of glass with a thin edge that is brightest at its top corners. `.card` a smaller one that can be pressed, `.is-on` with the purple ring. `.tile` a quiet box inside a panel. `.pop` a pop-up.
- `.btn` with `-primary`, `-quiet`, `-danger`, `-lg`. One primary to a section, except the boxes on the Businesses page: each has its own "See details", drawn inside the one link that is the whole box. `.pill` round outlined buttons in the header. `.seg` choose one of a few, `.field`, `.tag`.
- `.chat-tool` and `.send` in the message bar.
- React: `PageHead` (every page starts with it: title, bell and date), `Panel`, `Empty`, `Notice`, `Loading`, `SwitchRow` in `ui.tsx`; `PerfChart`, `ChartTypes`, `RangeBar`; `Popover`, `Month`; `PublicShell` for pages without a sign-in. Icons drawn from the picture are in `glyphs.tsx`, the rest are Lucide.

## Layout
- Computer: menu panel on the left, the page's panels on the right, the message bar under them on every page. Before the first business, pressing any part of the bar opens a small window that says "Start a business to unlock the agent", with a button to Businesses.
- Phone: logo, bell, calendar and menu on top, the same panels in one column, the message bar, five tabs.
- The menu lists only pages that exist. Agents, Automation, Content and Finance from the picture are left out until they are built.
- Works from 320 pixels wide, with no sideways scrolling.

## Background
The mountain lines are the default. Settings also offers Ridges, Purple light and Plain black (`BACKGROUNDS` in `src/lib/background.ts`, drawn in `src/index.css` under `data-bg`) and up to four photos of the user's own.
- A photo gets as much black over it as its brightest part needs (`shadeFor`), and the panels over it are 84% dark glass. `test-contrast.mjs` checks white, grey and purple words on both.
- On phones and tablets the logo, bell, calendar and menu stand straight on the background, with no bar or strip behind them, whichever look is on. They stay clear by themselves: the buttons are dark, and the logo has a soft dark edge.
- Photos belong to the user alone: the database gives them to nobody else, they are made small and lose their location data in the browser, and signing out clears them from the device.

## Moving cards
The row of businesses under the chart glides at 30 pixels a second and comes round again, like the companies in Apple's Stocks (`CardRow.tsx`), only when there are more cards than fit. It stands still under the pointer, a finger or the keyboard, while one business is chosen, when it is switched off in Settings, and always for people whose device asks for less motion. Nothing else in the app moves by itself.

## What the numbers are
The picture's names and amounts are samples and are nowhere in the code. The dashboard shows what a user's clients really paid them, after $TRAT's cut. For 7, 30 and 90 days each point is the total of the days that end there, so the line starts at the period before, ends at this one, and the difference is the change above it. Pressing a card shows that business alone. Analytics has the counts.

## Every screen has four states
Loading (grey bars in the shape of what comes), empty (what will be here and the one thing to do), error (what happened, that nothing was lost, and a way to try again), and not set up yet (what is missing and who adds it).

## Words
"Users" pay $TRAT. "Shop owners" are the people users sell to. Plain words, no income claims anywhere.

## Emails
`supabase/emails/*.html`: a black header with the logo, a white sheet, one purple button. `server/page.ts` draws the unsubscribe page in the same look.
