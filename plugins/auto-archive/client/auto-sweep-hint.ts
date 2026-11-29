const MINUTE_MS = 60_000;

/** The Auto-sweep switch's hint: a countdown to the next sweep once the daemon's timer runs. */
export function autoSweepHint(intervalMinutes: number, nextSweepAt: string | null, now: number): string {
  const schedule = nextSweepAt
    ? `Next sweep in ${formatMinutes(Math.round((Date.parse(nextSweepAt) - now) / MINUTE_MS))}.`
    : `Sweeps every ${formatMinutes(intervalMinutes)}, starting ${formatMinutes(intervalMinutes)} after you turn this on.`;
  return `${schedule} Use Preview sweep to archive now.`;
}

function formatMinutes(minutes: number): string {
  const total = Math.max(1, minutes);
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}
