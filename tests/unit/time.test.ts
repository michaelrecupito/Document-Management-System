import { describe, expect, it } from "vitest";
import { formatInZone, formatReportIso, formatReportTimestamp, REPORT_TIME_ZONE } from "@/lib/time";

describe("report timestamps (US Central)", () => {
  it("uses America/Chicago", () => {
    expect(REPORT_TIME_ZONE).toBe("America/Chicago");
  });

  it("stamps winter times in CST (UTC-6)", () => {
    expect(formatReportTimestamp("2026-11-30T21:04:05Z")).toBe("2026-11-30 3:04:05 PM CST");
    expect(formatReportIso("2026-11-30T21:04:05Z")).toBe("2026-11-30T15:04:05-06:00");
  });

  it("stamps summer times in CDT (UTC-5)", () => {
    expect(formatReportTimestamp("2026-07-04T17:00:00Z")).toBe("2026-07-04 12:00:00 PM CDT");
    expect(formatReportIso("2026-07-04T17:00:00Z")).toBe("2026-07-04T12:00:00-05:00");
  });

  it("does not depend on the server's own time zone", () => {
    // Same instant, same stamp, wherever the code runs (Vercel runs in UTC).
    expect(formatReportTimestamp(new Date(Date.UTC(2026, 0, 1, 5, 59, 59)))).toBe("2025-12-31 11:59:59 PM CST");
  });
});

describe("on-screen times in a person's own zone", () => {
  it("formats in the given zone with its abbreviation", () => {
    expect(formatInZone("2026-11-30T21:04:05Z", "America/New_York")).toBe("Nov 30, 2026, 4:04 PM EST");
    expect(formatInZone("2026-11-30T21:04:05Z", "America/Los_Angeles")).toBe("Nov 30, 2026, 1:04 PM PST");
  });
});
