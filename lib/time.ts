// Time handling. Timestamps are stored in UTC (timestamptz, database clock).
//   * Screens show each person's own time zone (their browser's), via <LocalTime />.
//   * Official records (acknowledgment reports and exports) are stamped in US Central time,
//     whatever the viewer's time zone, via formatReportTimestamp().

/** SDC's official time zone for compliance reports. Handles CST/CDT automatically. */
export const REPORT_TIME_ZONE = "America/Chicago";

/** Short date and time in the given zone, e.g. "Nov 30, 2026, 3:04 PM CST". */
export function formatInZone(value: string | Date, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  })
    .format(new Date(value))
    .concat(" ", zoneName(value, timeZone));
}

/** "CST" / "CDT" / "EST" ... for the zone at that instant. */
function zoneName(value: string | Date, timeZone: string | undefined): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
    .formatToParts(new Date(value))
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? "";
}

/**
 * Report stamp in US Central time, always with seconds and the zone, e.g.
 * "2026-11-30 3:04:05 PM CST". Unambiguous for auditors and sorts by date.
 */
export function formatReportTimestamp(value: string | Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: REPORT_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
      timeZoneName: "short",
    })
      .formatToParts(new Date(value))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second} ${parts.dayPeriod} ${parts.timeZoneName}`;
}

/**
 * ISO-8601 in US Central time with its UTC offset, e.g. "2026-11-30T15:04:05-06:00".
 * For CSV exports: machine-readable and still Central time.
 */
export function formatReportIso(value: string | Date): string {
  const date = new Date(value);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: REPORT_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZoneName: "longOffset",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const offset = String(parts.timeZoneName).replace("GMT", "") || "+00:00";
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
}

/** True if the timestamp is in the past. */
export function isPast(value: string): boolean {
  return new Date(value).getTime() < Date.now();
}

export const STATUS_TONE = { active: "green", invited: "amber", deactivated: "red" } as const;
