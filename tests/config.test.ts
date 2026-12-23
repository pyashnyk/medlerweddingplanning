import { describe, expect, it } from "vitest";
import { isAllowed, readConfig } from "@/lib/config";

const login = {
  AUTH_SECRET: "s",
  AUTH_GOOGLE_ID: "i",
  AUTH_GOOGLE_SECRET: "g",
  ALLOWED_EMAILS: "A@example.com, b@example.com",
};
const sheet = { GOOGLE_SHEET_ID: "x", GOOGLE_SERVICE_ACCOUNT_EMAIL: "y", GOOGLE_PRIVATE_KEY: "z" };

describe("settings", () => {
  it("defaults to open sample data", () => {
    expect(readConfig({})).toMatchObject({ source: "sample", loginReady: false, errors: [] });
  });
  it("locks real data until login is set up", () => {
    expect(readConfig({ DATA_SOURCE: "sheet", ...sheet }).errors).not.toEqual([]);
    expect(readConfig({ DATA_SOURCE: "sheet", ...sheet, ...login }).errors).toEqual([]);
  });
  it("locks the site when login is half set up, or the source is a typo", () => {
    expect(readConfig({ ...login, ALLOWED_EMAILS: "" }).errors).not.toEqual([]);
    expect(readConfig({ DATA_SOURCE: "sheets" }).errors).not.toEqual([]);
  });
  it("allows only the listed emails", () => {
    const config = readConfig(login);
    expect(isAllowed(config, "a@EXAMPLE.com")).toBe(true);
    expect(isAllowed(config, "c@example.com")).toBe(false);
    expect(isAllowed(config, undefined)).toBe(false);
    expect(isAllowed({ allowedEmails: [] }, "")).toBe(false);
    const three = readConfig({ ...login, ALLOWED_EMAILS: "a@x.com,b@x.com, c@x.com" });
    expect(three.errors).toEqual([]);
    expect(isAllowed(three, "c@x.com")).toBe(true);
    expect(isAllowed(three, "d@x.com")).toBe(false);
  });
});
