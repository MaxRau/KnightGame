# Design

## Context

`add-core-engine` provides a pure sim core (`dispatch`, `advance`, selectors), a real-time driver, persistence and the `window.__game` dev hook. This change adds only presentation. See proposal.md for motivation. The design docs stress that this UI is a throwaway placeholder, so the goal is the least code that exercises every engine feature.

## Goals / Non-Goals

**Goals:**
- Every engine capability is reachable and visible from the UI.
- Components read only from selectors and write only through commands.

**Non-Goals:**
- Visual polish, responsive or mobile layout, accessibility beyond semantic HTML and keyboard-focusable buttons, animations other than the progress bar.
- A graphical map or the compass skill tree. Both come later.

## Decisions

### D1. State subscription
A tiny store wraps the driver: `useGame(selector)` built on `useSyncExternalStore`. The driver notifies subscribers at most once per animation frame. Selectors from `src/sim` are memoised by state reference, so components re-render only when their slice changes.

*Alternative:* Redux or Zustand. That would add a dependency for no benefit, since the sim already provides immutable state and pure selectors.

### D2. Progress bar rendering
The progress bar width is computed from `(state.tick - startedAt) / duration` each frame via the subscription. For durations shorter than one frame at high speed, the bar shows a full, pulsing state instead of flickering.

### D3. Layout and styling
CSS grid on `body`, with `grid-template-areas` for top, tabs, left, main, right and bottom, with column widths of `1fr 2fr 1fr`. One plain CSS file with CSS variables for rarity colours and theme tokens. A location `theme` maps to a CSS class (`theme-farm`, `theme-forest`) that sets the background and border variables.

*Alternative:* a component library. That was rejected as overkill for throwaway prototyping.

### D4. Shared item list component
The inventory view and the equipment picker share one `ItemList` component: search, filter and sort controls, plus a row-render slot. This uses the same `inventoryQuery` selector, so filtering behaves identically in both places, and future vendor views will reuse it with the free-count badges.

### D5. Event log
The driver returns the events from each `advance` call. A log store (outside `GameState`, not saved) formats them through a `formatEvent(event, content)` function built on the text layer (one catalog template per event type, with display names filled in, as in `add-core-engine` D10), applying the summarise-above-20 rule per advance. The catch-up summary dialog reuses the same aggregation.

### D6. E2E content
The E2E suite builds with the fixture content set (`DATA_DIR=tests/fixtures/data`), so the UI tests don't depend on starter content and stay stable when content is tuned. One additional smoke run uses the real `data/` and checks only for console errors.

### D7. All UI text through the catalog
Every caption, heading, tooltip, section, slot name, and type and rarity label comes from `t()`. Every content name and description comes from `ct()`. A lint rule bans string literals in JSX in `src/ui`. Quoted strings in these specs (for example "Unequip first", "Empty", "???") describe the English catalog text, not hard-coded strings.

### D8. Dev speed control
It is rendered only when the build-time `DEV_HOOKS` flag is set, the same flag that gates `window.__game`.

## Risks / Trade-offs

- [Re-rendering every frame at high speed is slow] → Subscriptions are per-selector, and only the progress bar and log subscribe to the tick.
- [The throwaway UI accretes logic] → A review rule: any rule computed in `src/ui` that isn't formatting belongs in a sim selector.
