import type { Part } from "./model";

type Starter = { part: Part; title: string; location?: string; notes?: string; music?: string; key?: "ceremony" };
const OPTIONAL = "Optional. Keep or remove.";

/** Common events in a usual order. Only the ceremony gets a time. */
export const STARTER_EVENTS: Starter[] = [
  { part: "Getting ready", title: "Hair and makeup" },
  { part: "Getting ready", title: "Photographer arrives" },
  { part: "Getting ready", title: "Gifts, letters or private vows", notes: OPTIONAL },
  { part: "Getting ready", title: "First look", notes: OPTIONAL },
  { part: "Getting ready", title: "Wedding party and family photos" },
  { part: "Getting ready", title: "Vendors set up" },
  { part: "Ceremony", title: "Guests arrive", location: "Main Hall", music: "Prelude" },
  { part: "Ceremony", title: "Ceremony begins", location: "Main Hall", key: "ceremony" },
  { part: "Ceremony", title: "Processional", location: "Main Hall", music: "Processional" },
  { part: "Ceremony", title: "Bride's processional", location: "Main Hall", music: "Bride's processional" },
  { part: "Ceremony", title: "Readings", location: "Main Hall", notes: OPTIONAL },
  { part: "Ceremony", title: "Vows and rings", location: "Main Hall" },
  { part: "Ceremony", title: "Unity ceremony", location: "Main Hall", notes: OPTIONAL, music: "Unity ceremony" },
  { part: "Ceremony", title: "Recessional", location: "Main Hall", music: "Recessional" },
  { part: "Cocktail hour", title: "Cocktail hour", location: "Atrium", music: "Cocktail hour" },
  { part: "Cocktail hour", title: "Reset the Main Hall for dinner", location: "Main Hall" },
  { part: "Reception", title: "Wedding party entrance", location: "Main Hall", music: "Wedding party entrance" },
  { part: "Reception", title: "Couple's entrance", location: "Main Hall", music: "Couple's entrance" },
  { part: "Reception", title: "Welcome toast or blessing", location: "Main Hall", notes: OPTIONAL },
  { part: "Reception", title: "Dinner", location: "Main Hall", music: "Dinner playlist" },
  { part: "Reception", title: "Speeches", location: "Main Hall" },
  { part: "Reception", title: "Cake cutting", notes: OPTIONAL, music: "Cake cutting" },
  { part: "Reception", title: "First dance", location: "Atrium", music: "First dance" },
  { part: "Reception", title: "Special dances", location: "Atrium", notes: OPTIONAL, music: "Special dances" },
  { part: "Reception", title: "Horah", location: "Atrium", notes: OPTIONAL, music: "Horah" },
  { part: "Reception", title: "Open dancing", location: "Atrium" },
  { part: "After", title: "Send-off", notes: OPTIONAL },
  { part: "After", title: "Vendors pack up" },
];
