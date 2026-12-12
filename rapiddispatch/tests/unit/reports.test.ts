import { describe, expect, it } from "vitest";
import { istDate, reportQuerySchema } from "@/server/reports/service";
import { estimateEtaMinutes } from "@/lib/domain/assignment";
describe("daily reporting boundaries", () => {
  it("uses IST rather than the host's UTC day", () => {
    expect(istDate(new Date("2026-12-11T18:29:59Z"))).toBe("2026-12-11");
    expect(istDate(new Date("2026-12-11T18:30:00Z"))).toBe("2026-12-12");
  });
  it.each(["2026-02-30", "2026-13-01", "12-12-2026"])(
    "rejects invalid date %s",
    (date) => {
      expect(reportQuerySchema.safeParse({ date }).success).toBe(false);
    },
  );
  it("accepts leap days only in leap years", () => {
    expect(reportQuerySchema.safeParse({ date: "2028-02-29" }).success).toBe(
      true,
    );
    expect(reportQuerySchema.safeParse({ date: "2027-02-29" }).success).toBe(
      false,
    );
  });
});
describe("demo arrival estimate", () => {
  it.each([
    [0, 1],
    [1, 3],
    [12.5, 30],
    [25, 60],
  ])("estimates %s km as %s minutes", (distance, minutes) => {
    expect(estimateEtaMinutes(distance)).toBe(minutes);
  });
});
