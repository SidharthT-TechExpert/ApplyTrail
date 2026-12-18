import { DEFAULT_TIMEZONE } from '@jobtrack/shared';

export function formatDateTime(
  iso: string | null | undefined,
  timeZone = DEFAULT_TIMEZONE,
): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(date);
}

export function formatDateOnly(
  iso: string | null | undefined,
  timeZone = DEFAULT_TIMEZONE,
): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone,
  }).format(date);
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return '—';
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatDaysInStatus(statusChangedAt: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(statusChangedAt).getTime());
  const days = Math.floor(diffMs / 86_400_000);
  return days === 1 ? '1 day' : `${days} days`;
}

export function formatDateInput(
  iso: string | null | undefined,
  timeZone = DEFAULT_TIMEZONE,
): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).format(date);
}

export function dateInputToIso(dateStr: string): string | undefined {
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return undefined;
  return `${trimmed}T12:00:00.000Z`;
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }

  const utcEquivalent = Date.UTC(
    map.year ?? date.getUTCFullYear(),
    (map.month ?? 1) - 1,
    map.day ?? 1,
    map.hour ?? 0,
    map.minute ?? 0,
    map.second ?? 0,
  );
  return utcEquivalent - date.getTime();
}

export function formatDateTimeLocalInput(
  iso: string | null | undefined,
  timeZone = DEFAULT_TIMEZONE,
): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

export function dateTimeLocalToIso(localStr: string, timeZone = DEFAULT_TIMEZONE): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localStr.trim());
  if (!match) {
    const parsed = new Date(localStr);
    return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
  }

  const [, y, m, d, hh, mm] = match;
  const wallUtcMs = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0);
  const initialGuess = new Date(wallUtcMs);
  const offset = getTimeZoneOffsetMs(initialGuess, timeZone);
  const adjusted = new Date(wallUtcMs - offset);
  const refinedOffset = getTimeZoneOffsetMs(adjusted, timeZone);
  return new Date(wallUtcMs - refinedOffset).toISOString();
}
