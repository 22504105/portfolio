# Design system

Palette B, Cormorant Garamond (headlines) + Manrope (interface), editorial layout with hairlines
instead of cards. Tokens: `src/theme`. Components: `src/components/ui`. The approved Stitch screens
are the visual reference; this file records where the app deliberately differs from them.

## Tokens

- Colours — `src/theme/colors.ts` (light + dark, chart order, heatmap scale).
- Typography — `src/theme/tokens.ts`: display, headline, title, eyebrow, body, bodyStrong, label,
  caption, numeric, diary (reflection / journal reading) and `micro` (10/12, tab-bar star only).
- Spacing 4-point scale; radius sm 4 / md 8 / lg 14 (sheets) / pill; motion 150/200/250 ms.
- Touch targets ≥ 48 dp: smaller visual controls get `hitSlop`.

## Components (Phase 1a)

Text, Button (primary / secondary / ghost / quiet / destructive), IconButton (plain / outline / primary
square), TextField (underlined), SearchField, Select, CategoryPicker, DateField, TimeField,
Checkbox (square / round task circle; 48 dp touch target via hitSlop), Switch, ProgressRing, ProgressBar, Card, EditorialHeader,
SectionHeader, ListRow, Chip, SectionTabs (Studio / Progress), SegmentedControl (short fixed choices), EntityMarker, BottomSheet, Dialog / ConfirmDialog,
Toast (+ Undo), Skeleton (respects reduce motion), EmptyState, ErrorState, SyncStatusBadge, FAB.

Layout: AppHeader (wordmark · search · avatar), TabBar (5 slots, ✦ on the active tab), TopBar,
Screen, QuickCreateSheet, InDevelopment.

## Deviations from the mock-ups

| Id    | Where                                                     | Mock-up                                                                                | App                                                                                                | Reason                                                                                                                                                                       |
| ----- | --------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DS-1  | Quick-create badges                                       | Idea: rosewood icon on blush; Income: sageDeep icon on sage; Habit: cream icon on sage | Idea: `primary` icon; Income and Habit: `text` icon                                                | Icons need ≥ 3:1. Measured: rosewood/blush 2.7, sageDeep/sage 2.8 (dark 2.0), cream/sage ≈ 2.0. New values 3.7 and 5.3 (dark 3.1). Covered by `tests/unit/contrast.test.ts`. |
| DS-2  | Dark theme, text on sage                                  | spec lists text on sage 5.3 (light)                                                    | In dark, sage is a fill for rings and badges only: icons / large text (3.1:1), never body text     | Dark `#F3EDE2` on `#7E8C62` is 3.1:1.                                                                                                                                        |
| DS-3  | Tab bar labels                                            | fixed size                                                                             | One shared size for all labels, 12 → 10 sp, then truncate (`tabLabelSize`)                         | Spec §8: labels never wrap; per-label shrinking made tabs uneven at 360 dp / 1.3×.                                                                                           |
| DS-5  | Quick-create labels                                       | one line                                                                               | Up to two lines                                                                                    | "Journal entry" (and Russian labels) truncated at 360 dp / 1.3×.                                                                                                             |
| DS-4  | Placeholder screens                                       | —                                                                                      | Editorial "In development" page with phase, no fake data                                           | Spec §3.1.                                                                                                                                                                   |
| DS-6  | Task / habit forms                                        | Bottom sheet over the dimmed screen                                                    | Full-screen modal page with the same header (Cancel · title · Save)                                | Long scrolling forms with keyboard and native pickers (D-029).                                                                                                               |
| DS-7  | Onboarding planner hours                                  | One range slider 00:00–24:00                                                           | Two hour steppers (From / To)                                                                      | Exact values, works at 1.3× font scale, adjustable for screen readers (D-025).                                                                                               |
| DS-8  | Onboarding interests                                      | Chips with small icons and ✦ when selected                                             | Plain chips (selected = Rosewood Deep)                                                             | Same component as every other chip group; icons added nothing to the meaning.                                                                                                |
| DS-9  | Today empty states                                        | Manrope italic lines                                                                   | Manrope regular in `textSecondary`                                                                 | Manrope italic is not bundled; Android would fake it with a slanted regular.                                                                                                 |
| DS-10 | Today habit circle, done                                  | Sage ring with a sageDeep check                                                        | Sage fill with a `text` check                                                                      | sageDeep on sage is 2.8:1 (icons need 3:1); `text` on sage is 5.3:1.                                                                                                         |
| DS-11 | Today "Add an event" / "Track your first expense" buttons | Shown in the empty state                                                               | Not shown; Schedule explains that events come with the calendar, finance shows "Coming in Phase 5" | No button may open something that does not work yet (spec §3).                                                                                                               |
| DS-12 | Event form                                                | Bottom sheet                                                                           | Full-screen modal page, same header and rows (as DS-6)                                             | Long form with native pickers and a repeat editor.                                                                                                                           |
| DS-13 | Reflection                                                | "SAVED" label next to a back link                                                      | Saves itself 0.6 s after each change and shows the Saved badge                                     | No Save button to forget; one row per day.                                                                                                                                   |
| DS-14 | Inbox                                                     | Swipe a row to reveal "Today"                                                          | A "Plan" action under each row (Today / Tomorrow / date)                                           | Swipe actions are hard to discover and conflict with long-press dragging; same choices, visible.                                                                             |
| DS-15 | Task details                                              | "High priority" chip; Reschedule dropdown                                              | Priority chip shows the level only; "Move to" chips (Today / Tomorrow / Pick date / Inbox)         | Spec §6.2 (level name only); one tap instead of a menu.                                                                                                                      |
| DS-16 | Week view                                                 | Pink and grey blocks                                                                   | Events blush + rosewood edge; tasks misty fill + midnight edge                                     | Spec §11.1 colours.                                                                                                                                                          |
| DS-17 | Data screen                                               | CSV export, "Remove data", "Delete account" rows                                       | Not shown                                                                                          | They arrive with Phases 5–6; no row may lead nowhere.                                                                                                                        |
| DS-18 | Project board                                             | Drag cards between columns                                                             | ‹ › buttons move a card to the neighbouring column; list view reorders by drag                     | Exact, accessible, no conflict with horizontal scrolling (D-037).                                                                                                            |
| DS-19 | Note editor                                               | Toolbar docked above the keyboard                                                      | Toolbar above the text field, scrolls with the note                                                | Works with every keyboard height without measuring the IME.                                                                                                                  |
| DS-20 | Ideas                                                     | Long-press menu "Turn into"                                                            | "Turn into…" action under each idea                                                                | Visible and reachable without a hidden gesture.                                                                                                                              |
| DS-21 | Studio overview                                           | Journal lock icon                                                                      | No lock icon                                                                                       | The journal lock arrives with app lock in Phase 7.                                                                                                                           |

## Android text measurement

Centred italic serif text (EmptyState, ErrorState titles) must stretch to the full width: in a
centred column Android under-measures the italic glyphs and clips the last word ("No projects
yet" rendered as "No projects").

## Known mock-up flaws (follow the spec, not the picture)

Blocky font in some headings (must be Cormorant Garamond SemiBold Italic); drifting tab-bar icons in
some screens (reference: calendar month); savings names in the list; no approved Create budget
screen (build it in the style of Add transaction).
