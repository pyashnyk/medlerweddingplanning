# Design decisions

Follow these when adding or changing a page. Add new decisions here as they're made.

## Every main page has short instructional text

Each main page, and any section that isn't obvious, starts with a line or two saying what it's for and how to use it.

- **Length:** one or two short sentences. If it's longer, cut it.
- **Place:** directly under the title or main figure it explains, above the content.
- **Content:** what you can do here, or what a number includes and leaves out. Skip anything the page already makes obvious.
- **Wording:** plain and direct, using the same names as the buttons and tabs on the page.
- **Accuracy:** describe what the site really does. When a color, a rule or a button changes, update the text in the same change. Take numbers from the code where possible, such as `UPCOMING_DAYS`.
- **Style:** `text-ink-soft`, no wider than `max-w-prose`. Use `text-sm` for notes beside figures and within sections.

Current text:

| Where | File |
|---|---|
| Guests: total at the top | `src/components/TotalsPanel.tsx` |
| Cost: total at the top, Payments due, All costs | `src/components/budget/BudgetView.tsx` |
| Schedule: page intro | `src/components/day/Planner.tsx` |
| Venue: page intro, Room sizes | `src/components/venue/VenueHome.tsx` |
