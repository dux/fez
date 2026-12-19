# Fez examples refresh

Keep the hat, warm background, red accents, typography and live code on the [home page](https://dux.github.io/fez/). Give [Examples](https://dux.github.io/fez/examples.html) one job. Let someone try a component, see what changed and copy the HTML.

**Lead with “Schedule a message.”** Pick Monday at 09:30, switch to Date only, then switch back. The picker remembers 09:30. The value a form would send changes beside it. That small interaction shows typed props, state and ordinary HTML forms working together.

[Desktop concept](desktop.png) · [Phone concept with the picker open](mobile.png) · Static design studies, December 2026

![Proposed Examples page with a searchable list, a calendar and time grid, the resulting form value and a short usage snippet](desktop.png)

## Fix the live gallery first

Review of the public v4.3.5 site on 18 December 2026 in Chromium at 1440 × 900 and 390 × 844. I checked the rendered list, reviewed the component sources and exercised selected interactions. Counts vary with loading and viewport.

| What happened | First change | How to verify |
| --- | --- | --- |
| With Info selected, both code panels were visible. Clicking Fez component changed the active class while all three panels still occupied space. Hiding inactive panels in the browser took the page from 310,072 to 30,130 px. | In [ui-tabs](../../pages_src/root/fez/ui-tabs.fez), set the inactive panels’ `hidden` property when activating a tab. Fez deliberately keeps the parent’s slotted content outside the child’s scoped CSS. Use real tab buttons and keyboard navigation. | One visible panel per group under both CSS scope modes. Nested tabs keep their selection. Code editors measure correctly on first reveal. |
| Quick Select returned no match for `input-date` on a cold visit. Its list had one entry while the registry had 54. Later visits had all 54. | Replace the gallery’s “count stable for 200 ms” guess with the actual catalog. Check both [the site picker](../../pages_src/root/fez/fez-demo-nav.fez) and [the compiler default](../../src/fez/defaults-compiler.js) before changing shared behavior. | Delay component requests and immediately search for “date”. Enter opens the right example. Escape clears, then closes. |
| The [dark route map](https://dux.github.io/fez/examples.html#fez-demo-ui-map-route) showed repeated “API KEY REQUIRED” tiles underneath the plane. The color map rendered. | Use the working color configuration for the public sample. Correct the blanket “no API key” text and give unavailable layers a fallback. | Inspect the actual tiles, including attribution. A successful image response alone missed this failure. |
| The homepage says ~35 KB gzip, the [Docs](https://dux.github.io/fez/docs.html) intro says ~48 KB, and the [published minified build](https://dux.github.io/fez/dist/fez.min.js) measured 165,799 bytes and 56,664 bytes after gzip. | Keep measured sizes in Dist, clearly labeled by build. Link there from the homepage, README and Electron copy. Remove repeated hand-maintained numbers. | Compare with the published artifact on release. Keep historical changelog entries intact. |

## What deserves the first six spots

| Label | Component | First interaction |
| --- | --- | --- |
| Date & time | `input-datetime` (new) | Switch between a send time, a day and a time of day. Show the real field value on every change. |
| Transitions | `ui-transition` | Reorder three named tracks. Make Shuffle produce a different order every time. Remove one and watch the others slide into place. Respect reduced motion. |
| Photo gallery | `image-preview` | Open one of three deliberately chosen photos. Use arrows to move and Escape to return. Use stable local images and meaningful captions. |
| Dialog & drawer | `ui-dialog` | Edit a reminder in a drawer, then open it in a centered dialog. Remove “Test func pointer pass”, the clock puzzle and the unrelated toast. |
| Rich text editor | `input-html` | Edit a short release note and flip to Markdown. Keep one editor and one callout. Show what the hidden field stores. |
| 3D viewer | `ui-3d-viewer` | Rotate the sneaker and customize its lettering. Load one model on demand, with a poster and a useful fallback. Drop the second model from the opening view. |

The first four should work without third-party scripts. Mark the editor and viewer as integrations, with their dependencies visible before copying. The showcase order is independent of the file index.

## Edit the rest

Keep existing files, raw URLs and incoming example links working. Remove weak entries from navigation first. Delete a file only after checking consumers and deciding how to handle its public URL.

| Treatment | Current examples | Editorial decision |
| --- | --- | --- |
| Site internals | `fez-control`, `fez-demo-nav` | Remove from discovery. The picker currently demonstrates itself inside its own list. Remove the “Undocumented components” dump, including layout helpers and kitchen-sink internals. |
| Move to reference | `ui-border`, `ui-style`, `ui-time`, `ui-typeit` | Keep short recipes for dissolve, style macros, slots and typing. Retire the violet boxes, random numbers and color changes from the gallery. |
| One communication lesson | `bubble-alerter`, `ui-pub-sub`, `demo-global-state` | Show a board with a local notification and a shared unread count. Let visitors see who received the event. Remove random ping streams and test instructions. |
| One navigation lesson | `demo-hash-route`, `demo-hash-state`, `demo-url` | Use a reports view with a shareable filter and Back. Show the URL changing. Keep the parser table in reference. |
| One data lesson | `demo-await`, `ui-fetch` | Switch profiles quickly to see stale responses discarded. Add explicit delay, failure and retry controls. Remove random first-load failures and the external test POST. |
| One task board | `ui-todo`, `demo-slim`, `demo-kitchen-sink` | Lead with editable tasks and a remaining count. Offer Slim as a template variant and the full app as an advanced link. Hide debug JSON by default. |
| One preferences form | `ui-form`, `input-checkbox-toggle`, `input-country`, `input-currency`, `input-date` | Replace the two green test forms with a region, budget, renewal day and reminder setting. Put the submitted values beside the form. Keep each field directly searchable. |
| One color example | `ui-mixer`, `input-color` | Connect the picker and sliders to one swatch. Copy its hex value. |
| One profile example | `ui-avatar`, `ui-label`, `ui-btn`, `ui-button-nav`, `ui-star` | Show a person, status and rating, then a Save action with loading and success. Keep size and color permutations under Props. |
| One feedback example | `ui-toast`, `ui-confetti`, `ui-emoji` | Choose a reaction, see confirmation and undo it. Keep confetti optional. |
| Retain compact demos | `ui-tags`, `ui-tip`, `ui-clock`, `ui-filter`, `ui-card`, `ui-slider`, `ui-auto-height`, `ui-tabs` | Give each one obvious control and a visible result. Use real tab names, a FAQ for height and a front/back flashcard for flip. |
| Learn Fez | `ui-counter`, `demo-blocks`, `demo-context` | Keep the small teaching examples. Start two counters with an initialized shared maximum. Label the deliberate boundary failure and give it a recovery action. |
| Integrations and utilities | `ui-editor`, `ui-markdown`, `ui-fa`, `ui-ficon`, `ui-tippy`, `ui-map-route` | Show an edited Markdown preview, file list with icons and tooltips, and a repaired route. Explain which library each wraps and load only the selected example’s dependencies. |

## Port the Mail Boss picker

The source is `~/dev/rust/mail-boss/web/src/components/ui/input-datetime.fez`. Mail Boss uses the same component in Compose, vacation replies and meeting hours. Bring it to `pages_src/root/fez/input-datetime.fez` with its own `<info>` and `<demo>`. Keep the old [input-date](../../pages_src/root/fez/input-date.fez) independently loadable.

| Search result | Markup | Form value | Callback |
| --- | --- | --- | --- |
| Date & time | `<input-datetime name="send_at">` | `2026-12-21T09:30` | `on_change` |
| Date only | `<input-datetime name="day" time="false">` | `2026-12-21` | `on_change` |
| Time only | `<input-datetime name="start" date="false" step="15">` | `09:30` | `on_change` |
| Existing date field | `<input-date name="day">` | `21.12.2026` | `onchange` |

- Preserve the original calendar’s offsets, Unix timestamps, day-first input, Sunday start, month/year jump and callback. Keep its browser tests. Link to it from Date only as a distinct format option.
- For the new picker, default to the browser’s local clock. Keep wall-clock strings free of UTC conversions. Replace Mail Boss account-dependent helpers in `../../lib/time.js`, theme variables, `ui-icon` and `ui-button` with local date helpers, scoped defaults and native controls. Verify the file alone works with the CDN runtime.
- Keep the Monday-first calendar, hour/minute grid, relative label, minimum, step, clear, disabled state, error text and top-layer popover. On phones use the bottom sheet. Ensure Escape closes only the picker inside a dialog and returns focus. Avoid swallowing unrelated page clicks.
- Start the demo tomorrow at 09:30 local time. Offer Date only and Time only as searchable presets that update the snippet. Display the field’s actual FormData and a readable summary. Reset restores the initial choice. No message is sent. The desktop sketch shows the expanded grid for discovery. Use the same grid in the demo and the normal field popup.
- Test leap days, month/year rollover, minimum rounding past midnight, time-only minimum, off-step input, clearing, disabled form submission, parent value changes and restoring a hidden time. The Mail Boss source currently ignores minimum in time-only mode. Specify that behavior before porting. Test one bubbling input/change pair per changed pick and silent `setValue()`.

## Build and rollout

1. **Repair the current page.** Ship the tab, picker, map and copy fixes independently. Check cold loads and deep links before redesigning. A browser-only CSS experiment reduced layout height by about 90% but left all 109 editors mounted.
2. **Add the picker and its tests.** Make it reachable through Examples, raw view and Playground. Test the existing picker with [its browser suite](../../test/browser/input-date.test.js) alongside the new one. Use the new picker in a real form and inside a dialog.
3. **Mount one example at a time.** Replace the alphabetical loop in [system-blocks.fez](../../pages_src/root/system-blocks.fez) and the long [introduction](../../pages_src/root/examples.html) with the layout above. Search by label, tag and aliases. Keep a compact chooser on phones. Show usage first, props and source on demand, and retain editable source, Update, Playground handoff and CodePen. Keep draft edits when switching views.
   - Leave [the full file index](../../lib/site.js) available to raw pages and dependency loading. Add a small curated list for the visible choices, shared with [Playground](../../pages_src/root/playground.fez). Keep metadata about order, labels, aliases and dependencies there. Keep explanations and demo markup inside the component.
   - Load the selected example and its dependencies once. Include all four dynamically named `input-html` callout/image edit/view helpers. Keep those helpers out of pickers. Avoid fetching the entire list through `Fez.head` and then compiling it again block by block.
   - Preserve `examples.html#fez-demo-<name>`, including the existing Features links. Use the selected name as the source of truth. Isolate examples that write their own hash. Restore Back/Forward without a stale global scroll offset. Stop timers and listeners on exit.
4. **Curate in batches.** Start with the six featured examples, then consolidate the rest using the table. On Home keep the clock as the tiny first snippet, shorten the lead and put a “Try scheduling” link beside the interactive examples. Keep tags, move the tip calculator to Learn Fez, and replace repeated feature lists with links to Features. On phones bring the first live result above the long install line. In Playground use one Fez brand header and make the selected example match the loaded source.

**Release checks** — Search works before components finish loading. One gallery demo is active. The initial picker loads no code editor, map, 3D model or rich text library. Each featured example survives a direct link, a keyboard-only pass, a phone-sized viewport and a round trip through Playground. Verify the dependency failures separately. Run targeted browser tests, `bun run test` and the static site checks before release.
