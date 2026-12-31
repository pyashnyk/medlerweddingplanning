# Wedding planner

A private wedding planning site, backed by a Google Sheet.
Built with Next.js, TypeScript and Tailwind.

| Step | Status |
|---|---|
| Foundation: login, safe saving, sample data | Built |
| 1. Guests and RSVPs | Built |
| 2. Budget | Built |
| 3. Venue layout | Built |
| 4. Wedding day plan | Built |

The home page brings all four together, with one list of what needs attention.

## Run it on your computer

Needs [Node.js](https://nodejs.org) 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. It starts with made-up guests, and no accounts are needed.

Checks: `npm test`, `npm run typecheck`, `npm run build`.

## Put it online

1. In Vercel, import this repository. Leave every setting as it is.
2. With no environment variables set, it shows sample data only. Sample edits reset now and then online.

## Set up Google login

1. In [Google Cloud](https://console.cloud.google.com), create a project.
2. Set up the OAuth consent screen as **External**, and add everyone who will sign in as a test user.
3. Create an OAuth client ID of type **Web application** with these redirect addresses:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://YOUR-SITE.vercel.app/api/auth/callback/google`
4. Enter the four login settings from `.env.example`, then redeploy.

If login is only partly set up, the site locks itself.

## Connect the sheet

Start with a **copy** of your sheet.

1. In the same Google Cloud project, enable the **Google Sheets API**.
2. Create a service account and a JSON key for it.
3. Share the sheet copy with the service account's email as an **Editor**.
4. Enter the three sheet settings, change `DATA_SOURCE` to `sheet`, then redeploy.
5. Open the site and review the setup screen. Nothing is written until you confirm.

Delete the downloaded key file once its values are in Vercel.

## Design decisions

Choices to follow when changing the site are in [docs/design-decisions.md](docs/design-decisions.md).

## How the budget works

- **Your budget** is the Budget column and **quoted cost** is Quoted Cost. Until there's a quote, the budget amount is used and marked **tentative**.
- Items are grouped by the sheet's **Cost Category** column. The totals at the top and on the home page count only **Wedding** items. Payments due cover every category.
- **Paid** adds up the payments marked Paid in the site's **Payments** tab.
- The **final bill** is whatever is left after the payments already scheduled. Its date comes from "When is the final payment due?".
- Payments due within 30 days show as upcoming. "Today" uses `TIME_ZONE`, which is Chicago unless you change it.
- The site changes "Amount Paid to Date" only when you press the button to do so, and never if the cell holds a formula.

## How venue layouts work

- Each layout has its own tab, listed in **Site Layouts**. Leave those tabs to the site: it won't save over one with formulas, extra columns or rows it can't read.
- Positions are in feet from the room's top-left corner. Seats are linked by Guest ID.
- Rooms were traced from the venue's drawing and are approximate until you enter real measurements under **Room sizes**.
- Archiving a layout hides it from the site. Its tab stays in the sheet.

## How the wedding day works

- Events, music and contacts are in the **Wedding Day**, **Wedding Music** and **Wedding Contacts** tabs.
- Times before 4 AM count as the end of the night. Events need a length before overlaps can be spotted.
- **Phone view** (`/day`) keeps a copy on each phone that opens it, so it works without signal. Open it again after changing the plan. Signing out removes the copy.
- **Print schedule** never includes the budget or guest list. Contacts are left off unless you tick the box.

## How your sheet is protected

- Rows are found by permanent ID and columns by header name, so sorting and moving columns is safe.
- Before saving, the site re-reads the sheet. It stops if a cell has changed since you saw it, and never overwrites a formula.
- Each save is all-or-nothing and is recorded in the **Site Change Log** tab.
- Google Sheets can't lock a row. If someone sorts or edits in the instant between the check and the save, the site detects it afterwards and warns you.
- Don't rename the site's columns or tabs, and leave the ID columns alone. If you type a new guest into the sheet, run setup again to give them an ID.
