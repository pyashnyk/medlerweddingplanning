import type { Tab } from "../sheet/types";
import { GUEST_TAB, HOUSEHOLD_TAB } from "./model";

/** Made-up people only. Same headers and the same kinds of quirks as the real sheet. */
const GUESTS: [name: string, category: string, side: string, relation: string, under21?: boolean][] = [
  ["Nora Vale", "Bride", "Bride", "N/A"],
  ["Theo Marsh", "Groom", "Groom", "N/A"],
  ["Ingrid Vale", "Parent", "Bride", "Mom"],
  ["Desmond Vale", "Parent", "Bride", "Dad"],
  ["Celia Marsh", "Parent", "Groom", "Mom"],
  ["Ruben Marsh", "Parent", "Groom", "Dad"],
  ["Petra Lindqvist (Vale)", "Matron of Honor", "Bride", "Sister"],
  ["Oskar Lindqvist", "Officiant", "Bride", "Brother in law"],
  ["Tilda Lindqvist", "Niece", "Bride", "Niece", true],
  ["Gideon Marsh", "Best Man", "Groom", "Brother"],
  ["Priya Raman", "Bridesmaid", "Bride", "N/A"],
  ["Callum Reyes", "Friend", "Bride", "N/A"],
  ["Mattie Osei", "Groomsman", "Groom", "N/A"],
  ["Lucia Ferrant", "Friend", "Groom", "N/A"],
  ["Harold Quill", "Extended family", "Groom", "Grandfather"],
  ["Winifred Quill", "Extended family", "Groom", "Grandmother"],
  ["Tommy Ashby", "Friend", "Groom", "N/A"],
  ["Beatrix Ashby", "Friend", "Groom", "N/A"],
  ["Felix Ashby", "Friend", "Groom", "N/A", true],
  ["Sunniva Holt", "Coworker", "Bride", "N/A"],
  ["Emeka Holt (Sunniva's SO)", "Coworker's SO", "Bride", "N/A"],
  ["Marguerite Dune", "Friends of parents", "Bride", "N/A"],
  ["Alistair Dune", "Friends of parents", "Bride", "N/A"],
  ["Yusuf Kaplan", "Friend", "Bride", "N/A"],
];

const HOUSEHOLDS: [name: string, city: string, state: string][] = [
  ["Nora Vale and Theo Marsh", "Sampleton", "IL"],
  ["Ingrid Vale and Desmond Vale", "Sampleton", "IL"],
  ["Celia Marsh and Ruben Marsh", "Exampleville", "OH"],
  ["Petra Lindqvist, Oskar Lindqvist, Tilda Lindqvist", "Placeholder", "MN"],
  ["Gideon Marsh", "Exampleville", "OH"],
  ["Priya Raman and Callum Reyes", "Mockingham", "NY"],
  ["Matthew Osei and Lucia Ferrant", "Mockingham", "NY"],
  ["Harold Quill and Winifred Quill", "Exampleville", "OH"],
  ["Thomas Ashby, Beatrix Ashby, and Felix Ashby", "Sampleton", "IL"],
  ["Sunniva Holt and Emeka Holt", "Sampleton", "IL"],
  ["Marguerite Dune & Alistair Dune, Rowan Dune", "Placeholder", "MN"],
  ["Yusuf Kaplan", "Mockingham", "NY"],
];

const GUEST_HEADERS = ["Name", "Category", "Bride or Groom?", "Family Relationship", "Under 21?"];
const HOUSEHOLD_HEADERS = [
  "Guest name",
  "Phone number",
  "Email address",
  "Street address",
  "Apt/Suite",
  "City",
  "State",
  "ZIP",
];

const toCells = (rows: string[][]) => rows.map((r) => r.map((value) => ({ value })));

/** The sheet as it looks before setup. */
export function rawSampleTabs(): Tab[] {
  return [
    {
      title: GUEST_TAB,
      sheetId: 1,
      rowCount: 500,
      columnCount: 24,
      cells: toCells([
        GUEST_HEADERS,
        ...GUESTS.map(([n, c, s, r, u]) => [n, c, s, r, u ? "Yes" : "No"]),
      ]),
      filter: { range: { sheetId: 1, startRowIndex: 0, endRowIndex: 500, startColumnIndex: 0, endColumnIndex: 5 } },
    },
    {
      title: HOUSEHOLD_TAB,
      sheetId: 2,
      rowCount: 500,
      columnCount: 26,
      cells: toCells([
        HOUSEHOLD_HEADERS,
        ...HOUSEHOLDS.map(([n, city, state]) => [n, "", "", "1 Example Street", "", city, state, "00000"]),
      ]),
    },
  ];
}

/** Replies already received in the sample, by guest name. */
export const SAMPLE_REPLIES: Record<string, [rsvp: string, meal?: string, dietary?: string]> = {
  "Nora Vale": ["Attending", "Fish"],
  "Theo Marsh": ["Attending", "Beef"],
  "Ingrid Vale": ["Attending", "Chicken", "No shellfish"],
  "Desmond Vale": ["Attending", "Beef"],
  "Petra Lindqvist (Vale)": ["Attending", "Vegetarian", "Vegetarian"],
  "Oskar Lindqvist": ["Attending", "Beef"],
  "Tilda Lindqvist": ["Attending", "Kids", "Peanut allergy"],
  "Priya Raman": ["Attending"],
  "Callum Reyes": ["Attending", "Chicken"],
  "Harold Quill": ["Declined"],
  "Winifred Quill": ["Declined"],
};
