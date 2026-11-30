// Timestamps are stored in UTC; the UI shows them in the company's time zone (APP_TIME_ZONE).
const timeZone = process.env.APP_TIME_ZONE || "America/New_York";

const dateTime = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone });

export function formatDateTime(value: string | null | undefined): string {
  return value ? dateTime.format(new Date(value)) : "—";
}

export const STATUS_TONE = { active: "green", invited: "amber", deactivated: "red" } as const;

/** True if the timestamp is in the past. (Server render; evaluated per request.) */
export function isPast(value: string): boolean {
  return new Date(value).getTime() < Date.now();
}
