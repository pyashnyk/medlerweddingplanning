# Wedding planner

A private wedding planning site for two people, backed by a Google Sheet.
Built with Next.js, TypeScript and Tailwind.

| Step | Status |
|---|---|
| Foundation: login, safe saving, sample data | Built |
| 1. Guests and RSVPs | Built, using sample data |
| 2. Budget | Next |
| 3. Venue layout | Planned |
| 4. Wedding day plan | Planned |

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
2. Set up the OAuth consent screen as **External**, and add both of your emails as test users.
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

## How your sheet is protected

- Rows are found by permanent ID and columns by header name, so sorting and moving columns is safe.
- Before saving, the site re-reads the sheet. It stops if a cell has changed since you saw it, and never overwrites a formula.
- Each save is all-or-nothing and is recorded in the **Site Change Log** tab.
- Google Sheets can't lock a row. If someone sorts or edits in the instant between the check and the save, the site detects it afterwards and warns you.
- Don't rename the site's columns or tabs, and leave the ID columns alone. If you type a new guest into the sheet, run setup again to give them an ID.
