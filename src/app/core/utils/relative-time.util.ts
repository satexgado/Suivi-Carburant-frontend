/**
 * « à l'instant », « il y a 1 min », « il y a 12 min », « il y a 2 h » — for a moment that is at most a few minutes old
 * (the list of the people online). A moment in the future (a clock a little ahead of the server's) reads as « à l'instant ».
 * Pure function of `now`, so it is tested with a fixed day.
 */
export function relativeTime(iso: string | null | undefined, now: Date = new Date()): string {
  const moment = iso ? new Date(iso).getTime() : NaN;
  if (Number.isNaN(moment)) {
    return '';
  }

  const seconds = Math.max(0, Math.round((now.getTime() - moment) / 1000));
  if (seconds < 45) {
    return "à l'instant";
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `il y a ${minutes} min`;
  }
  return `il y a ${Math.round(minutes / 60)} h`;
}
