import { describe, expect, it } from "vitest";
import {
  isIsoDate,
  parseRequestDraft,
  todayInJerusalem,
} from "../src/lib/request-validation";

describe("request validation", () => {
  it("accepts real ISO calendar dates and rejects impossible dates", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("2027-2-09")).toBe(false);
  });

  it("uses Jerusalem's local date for the minimum exit date", () => {
    expect(todayInJerusalem(new Date("2027-01-01T22:30:00.000Z"))).toBe(
      "2027-01-02",
    );
  });

  it("requires the replaced teacher except for a class merge", () => {
    const base = {
      teacher: "חן אביטל",
      kind: "מילוי מקום עח שהות",
      covered: "",
      coverDate: "2027-01-01",
      coverTime: "שיעור 2",
      exitDate: "2099-01-01",
      note: "",
    };
    expect(parseRequestDraft(base)).toBeNull();
    expect(
      parseRequestDraft({ ...base, kind: "איחוד 2 כיתות" }),
    ).not.toBeNull();
  });

  it("rejects invalid lesson values, notes, and past exit dates", () => {
    const base = {
      teacher: "רעות צדקני",
      kind: "מילוי מקום עח פרטני",
      covered: "חן אביטל",
      coverDate: "2027-01-01",
      coverTime: "שיעור 3",
      exitDate: "2099-01-01",
      note: "",
    };
    expect(parseRequestDraft({ ...base, coverTime: "שיעור 99" })).toBeNull();
    expect(parseRequestDraft({ ...base, note: "x".repeat(1001) })).toBeNull();
    expect(parseRequestDraft({ ...base, exitDate: "2000-01-01" })).toBeNull();
  });
});
