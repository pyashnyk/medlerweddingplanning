import { randomInt } from "node:crypto";

const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // no lookalikes such as 0/O or 1/I/L
export const newId = (prefix: "G" | "H" | "B" | "P" | "L" | "I" | "E" | "M" | "C") =>
  `${prefix}-${Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;
