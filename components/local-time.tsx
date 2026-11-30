"use client";

import { useSyncExternalStore } from "react";
import { formatInZone, REPORT_TIME_ZONE } from "@/lib/time";

const subscribe = () => () => {};

/**
 * Shows a UTC timestamp in the viewer's own time zone (from their browser).
 * The server doesn't know the viewer's zone, so the first paint uses Central time and the
 * browser swaps in local time right after loading. Hover shows the exact UTC value.
 */
export function LocalTime({ value }: { value: string | null | undefined }) {
  const zone = useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => REPORT_TIME_ZONE,
  );
  if (!value) return <>—</>;
  return (
    <time dateTime={value} title={new Date(value).toISOString()}>
      {formatInZone(value, zone)}
    </time>
  );
}
