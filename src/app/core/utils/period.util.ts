/**
 * Calendar periods of the screens that filter by a range of days (Finances; the Historique shares localIso()): the dates a
 * choice stands for, the previous period it is compared with, and the words that describe both. Pure functions of
 * `today`, so they are tested with a fixed day. Dates travel as local Y-m-d strings (toISOString() would shift to UTC).
 */

export const FR_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const FR_MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export type PeriodKey = 'all' | 'today' | '7d' | '30d' | 'month' | 'lastmonth' | 'ym' | 'custom';

/** What the user picked: a preset, a precise month/year (`month` null = the whole year), or two dates. */
export interface PeriodSelection {
  key: PeriodKey;
  year?: number;
  /** 0-11, or null for the whole year (key 'ym'). */
  month?: number | null;
  from?: string;
  to?: string;
}

export interface ResolvedPeriod {
  /** Null for « Toutes les dates » (the server then starts at the first demande). */
  from: string | null;
  to: string;
  /** The period it is compared with; null when there is nothing to compare (« Toutes les dates »). */
  prevFrom: string | null;
  prevTo: string | null;
  /** « vs 30 jours précédents ». */
  prevLabel: string;
  /** « 30 derniers jours · 5 oct. – 3 nov. 2026 », or « Toutes les dates ». */
  label: string;
  /** Text of the trigger: the preset's name, « Novembre 2026 », « Année 2026 », « Personnalisée »; « Période » for all. */
  buttonLabel: string;
}

export const PERIOD_PRESETS: { key: PeriodKey; label: string }[] = [
  { key: 'all', label: 'Toutes les dates' },
  { key: 'today', label: "Aujourd'hui" },
  { key: '7d', label: '7 derniers jours' },
  { key: '30d', label: '30 derniers jours' },
  { key: 'month', label: 'Ce mois' },
  { key: 'lastmonth', label: 'Mois dernier' },
];

/** Local calendar date as Y-m-d (toISOString() would shift it to UTC). */
export function localIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A Y-m-d string as a local date, or null when it is not one. */
export function parseIso(iso: string | undefined | null): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return match ? new Date(+match[1], +match[2] - 1, +match[3]) : null;
}

const DAY = 86_400_000;
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
/** Calendar arithmetic, not milliseconds: a daylight-saving change would otherwise land on the day before or after. */
const shiftDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
/** Index of a month on one axis (year × 12 + month), so that « the month before » is index − 1 across years. */
const monthIndex = (date: Date) => date.getFullYear() * 12 + date.getMonth();
const monthStart = (index: number) => new Date(Math.floor(index / 12), index % 12, 1);
const monthEnd = (index: number) => new Date(Math.floor(index / 12), (index % 12) + 1, 0);
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const dayText = (date: Date, withYear: boolean) => `${date.getDate()} ${FR_MONTHS_SHORT[date.getMonth()]}${withYear ? ` ${date.getFullYear()}` : ''}`;

export function resolvePeriod(selection: PeriodSelection, today: Date = new Date()): ResolvedPeriod {
  const now = startOfDay(today);
  const currentMonth = monthIndex(now);
  const earlier = (days: number) => shiftDays(now, -days);

  let from: Date | null;
  let to: Date = now;
  let prevFrom: Date | null = null;
  let prevTo: Date | null = null;
  let prevLabel = 'période précédente';
  let custom: string | null = null;

  switch (selection.key) {
    case 'all':
      from = null;
      break;
    case 'today':
      from = now;
      prevLabel = 'hier';
      break;
    case '7d':
      from = earlier(6);
      prevLabel = '7 jours précédents';
      break;
    case 'month': {
      from = monthStart(currentMonth);
      prevFrom = monthStart(currentMonth - 1);
      // The same number of days as elapsed this month, never past the end of the previous one.
      prevTo = new Date(Math.min(shiftDays(prevFrom, to.getDate() - from.getDate()).getTime(), monthEnd(currentMonth - 1).getTime()));
      prevLabel = `même période en ${FR_MONTHS[(currentMonth - 1 + 12) % 12]}`;
      break;
    }
    case 'lastmonth':
      from = monthStart(currentMonth - 1);
      to = monthEnd(currentMonth - 1);
      prevFrom = monthStart(currentMonth - 2);
      prevTo = monthEnd(currentMonth - 2);
      prevLabel = FR_MONTHS[(currentMonth - 2 + 24) % 12];
      break;
    case 'ym': {
      const year = selection.year ?? now.getFullYear();
      if (selection.month !== null && selection.month !== undefined) {
        const index = year * 12 + selection.month;
        from = monthStart(index);
        to = new Date(Math.min(monthEnd(index).getTime(), now.getTime()));
        prevFrom = monthStart(index - 1);
        prevTo = monthEnd(index - 1);
        prevLabel = FR_MONTHS[(index - 1 + 12) % 12];
        custom = `${capitalize(FR_MONTHS[selection.month])} ${year}`;
      } else {
        from = new Date(year, 0, 1);
        to = new Date(Math.min(new Date(year, 11, 31).getTime(), now.getTime()));
        // The previous year over the same span of days.
        prevFrom = new Date(year - 1, 0, 1);
        prevTo = new Date(year - 1, to.getMonth(), to.getDate());
        prevLabel = String(year - 1);
        custom = `Année ${year}`;
      }
      break;
    }
    case 'custom': {
      from = parseIso(selection.from) ?? null;
      to = parseIso(selection.to) ?? now;
      if (from && from > to) {
        [from, to] = [to, from];
      }
      custom = 'Personnalisée';
      break;
    }
    default:
      // '30d'
      from = earlier(29);
      prevLabel = '30 jours précédents';
  }

  // A preset without its own comparison (today, 7d, 30d, custom): the span of the same length just before.
  if (from && prevFrom === null) {
    const days = Math.round((to.getTime() - from.getTime()) / DAY) + 1;
    prevFrom = shiftDays(from, -days);
    prevTo = shiftDays(from, -1);
  }

  const presetName = PERIOD_PRESETS.find((p) => p.key === selection.key)?.label;
  const name = presetName ?? custom ?? '';
  const range =
    from === null
      ? `jusqu'au ${dayText(to, true)}`
      : from.getTime() === to.getTime()
        ? dayText(from, true)
        : `${dayText(from, from.getFullYear() !== to.getFullYear())} – ${dayText(to, true)}`;

  return {
    from: from ? localIso(from) : null,
    to: localIso(to),
    prevFrom: from && prevFrom ? localIso(prevFrom) : null,
    prevTo: from && prevTo ? localIso(prevTo) : null,
    prevLabel,
    label: selection.key === 'all' ? 'Toutes les dates' : `${name} · ${range}`,
    buttonLabel: selection.key === 'all' ? 'Période' : name,
  };
}

/**
 * The two bounds (Y-m-d, empty = open) a selection stands for **when a report keeps it**: a saved report must not freeze « the year
 * so far » at the day it was saved, so a whole year runs to 31 December and a month to its last day (resolvePeriod() clips both at
 * today, which is right for a screen that looks at the present, wrong for a stored filter). A preset (« 30 derniers jours ») can only
 * be kept as the dates it stands for today.
 */
export function periodSelectionToRange(selection: PeriodSelection, today: Date = new Date()): [string, string] {
  switch (selection.key) {
    case 'all':
      return ['', ''];
    case 'custom':
      return [selection.from ?? '', selection.to ?? ''];
    case 'ym': {
      const year = selection.year ?? today.getFullYear();
      if (selection.month !== null && selection.month !== undefined) {
        const index = year * 12 + selection.month;
        return [localIso(monthStart(index)), localIso(monthEnd(index))];
      }
      return [`${year}-01-01`, `${year}-12-31`];
    }
    default: {
      const resolved = resolvePeriod(selection, today);
      return [resolved.from ?? '', resolved.to];
    }
  }
}

/** The reverse, to show a stored range in the period pill: a whole year or a whole month reads as such, anything else as two dates. */
export function rangeToPeriodSelection(from: string, to: string): PeriodSelection {
  if (!from && !to) {
    return { key: 'all' };
  }
  const start = parseIso(from);
  const end = parseIso(to);
  if (start && end && start.getFullYear() === end.getFullYear()) {
    const year = start.getFullYear();
    if (start.getMonth() === 0 && start.getDate() === 1 && end.getMonth() === 11 && end.getDate() === 31) {
      return { key: 'ym', year, month: null };
    }
    if (start.getMonth() === end.getMonth() && start.getDate() === 1 && localIso(end) === localIso(monthEnd(year * 12 + start.getMonth()))) {
      return { key: 'ym', year, month: start.getMonth() };
    }
  }
  return { key: 'custom', from, to };
}

/** The quick choices of the « Période » filter pill of the lists (Historique, Demandes de matériel). */
export type PeriodPreset = 'aujourdhui' | '7j' | '30j' | 'ce_mois' | 'mois_dernier';

export const PERIOD_PRESET_OPTIONS: { value: PeriodPreset; label: string }[] = [
  { value: 'aujourdhui', label: "Aujourd'hui" },
  { value: '7j', label: '7 derniers jours' },
  { value: '30j', label: '30 derniers jours' },
  { value: 'ce_mois', label: 'Ce mois' },
  { value: 'mois_dernier', label: 'Mois dernier' },
];

/** The dates (Y-m-d) a Période preset stands for, today being `today`. */
export function periodPresetRange(preset: PeriodPreset, today = new Date()): { from: string; to: string } {
  const day = (offset: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  switch (preset) {
    case 'aujourdhui':
      return { from: localIso(day(0)), to: localIso(day(0)) };
    case '7j':
      return { from: localIso(day(-6)), to: localIso(day(0)) };
    case '30j':
      return { from: localIso(day(-29)), to: localIso(day(0)) };
    case 'ce_mois':
      return { from: localIso(new Date(today.getFullYear(), today.getMonth(), 1)), to: localIso(new Date(today.getFullYear(), today.getMonth() + 1, 0)) };
    default:
      return { from: localIso(new Date(today.getFullYear(), today.getMonth() - 1, 1)), to: localIso(new Date(today.getFullYear(), today.getMonth(), 0)) };
  }
}
