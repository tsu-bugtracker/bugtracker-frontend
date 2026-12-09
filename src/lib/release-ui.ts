import type {
  BugSummaryDto,
  ReleaseSummaryDtoStatus,
} from '@/api/generated/model';

export const RELEASE_STATUS_LABELS: Record<ReleaseSummaryDtoStatus, string> = {
  PLANNED: 'Черновик',
  RELEASED: 'Выпущен',
};

export const RELEASE_STATUS_BADGE_CLASS: Record<
  ReleaseSummaryDtoStatus,
  string
> = {
  PLANNED: 'border-blue-500/60 bg-background text-blue-600',
  RELEASED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

/**
 * Formats release version with a leading `v` prefix when absent.
 */
export function formatReleaseVersion(version?: string | null): string {
  const trimmed = version?.trim();
  if (!trimmed) {
    return '—';
  }
  return /^v/i.test(trimmed) ? trimmed : `v${trimmed}`;
}

/**
 * Formats YYYY-MM-DD or ISO timestamp as DD.MM.YYYY without timezone shift.
 */
export function formatReleaseDate(value?: string | null): string {
  if (!value) {
    return '—';
  }

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch;
    return `${day}.${month}.${year}`;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/**
 * Suggests the next unique version string based on the current version.
 */
export function suggestNextVersion(
  version: string,
  existingVersions: string[],
): string {
  const existingSet = new Set(
    existingVersions.map((item) => item.trim().toLowerCase()),
  );
  const raw = version.trim();
  if (!raw) {
    return '1.0.0';
  }

  const hasPrefix = /^v/i.test(raw);
  const prefix = hasPrefix ? raw[0] : '';
  const body = hasPrefix ? raw.slice(1) : raw;
  const parts = body.split('.');

  const candidateParts = [...parts];
  if (candidateParts.length === 2 && /^\d+$/.test(candidateParts[1])) {
    candidateParts.push('1');
  } else {
    const lastIdx = candidateParts.length - 1;
    const lastNum = Number.parseInt(candidateParts[lastIdx], 10);
    if (!Number.isNaN(lastNum)) {
      candidateParts[lastIdx] = String(lastNum + 1);
    } else {
      candidateParts.push('1');
    }
  }

  let guard = 0;
  while (guard < 50) {
    const candidate = `${prefix}${candidateParts.join('.')}`;
    if (!existingSet.has(candidate.toLowerCase())) {
      return candidate;
    }
    const lastIdx = candidateParts.length - 1;
    const lastNum = Number.parseInt(candidateParts[lastIdx], 10);
    candidateParts[lastIdx] = Number.isNaN(lastNum)
      ? `${candidateParts[lastIdx]}1`
      : String(lastNum + 1);
    guard += 1;
  }

  return `${raw}.1`;
}

/**
 * Returns the Russian plural form for a given integer count.
 */
export function pluralizeRu(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const abs = Math.abs(count) % 100;
  const mod10 = abs % 10;
  if (abs > 10 && abs < 20) {
    return many;
  }
  if (mod10 === 1) {
    return one;
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return few;
  }
  return many;
}

/**
 * Checks whether a bug is closed with FIXED resolution.
 */
export function isConfirmedFixBug(bug: BugSummaryDto): boolean {
  return bug.status === 'CLOSED' && bug.resolution === 'FIXED';
}

/**
 * Checks whether a bug is closed with a non-FIXED resolution.
 */
export function isClosedNonFixedBug(bug: BugSummaryDto): boolean {
  return bug.status === 'CLOSED' && bug.resolution !== 'FIXED';
}

/**
 * Checks whether a bug is an open CRITICAL or HIGH priority risk.
 */
export function isOpenRiskBug(bug: BugSummaryDto): boolean {
  return (
    bug.status !== 'CLOSED' &&
    (bug.priority === 'CRITICAL' || bug.priority === 'HIGH')
  );
}

/**
 * Builds releaseNotes payload for publishRelease with optional risk/empty summary.
 */
export function buildPublishReleaseNotes(params: {
  description?: string | null;
  isEmpty: boolean;
  risksAccepted: boolean;
  confirmedCount: number;
  pendingCount: number;
}): string | undefined {
  const lines: string[] = [];

  if (params.isEmpty) {
    lines.push('Без изменений.');
  } else if (params.risksAccepted) {
    const confirmedLabel = pluralizeRu(
      params.confirmedCount,
      'подтверждённое исправление',
      'подтверждённых исправления',
      'подтверждённых исправлений',
    );
    const pendingLabel = pluralizeRu(
      params.pendingCount,
      'изменение ожидает проверки',
      'изменения ожидают проверки',
      'изменений ожидают проверки',
    );
    lines.push(
      `Риски приняты тимлидом: ${params.confirmedCount} ${confirmedLabel}, ${params.pendingCount} ${pendingLabel}.`,
    );
  }

  const trimmedDescription = params.description?.trim();
  if (trimmedDescription) {
    lines.push(trimmedDescription);
  }

  if (lines.length === 0) {
    return undefined;
  }

  return lines.join('\n\n');
}
