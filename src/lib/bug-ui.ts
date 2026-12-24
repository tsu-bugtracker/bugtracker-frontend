import { downloadAttachment } from '@/api/generated/bugs/bugs';
import type {
  BugDetailsDtoPriority,
  BugDetailsDtoResolution,
  BugDetailsDtoStatus,
  BugHistoryEntryDto,
  BugLinkDtoLinkType,
  ReleaseShortDtoStatus,
  UserShortDto,
} from '@/api/generated/model';
import { parseCalendarDate } from '@/lib/date';
import {
  BUG_PRIORITY_LABELS_RU,
  BUG_STATUS_LABELS_RU,
} from '@/lib/permissions';

export const BUG_STATUS_BADGE_CLASS: Record<BugDetailsDtoStatus, string> = {
  NEW: 'border-slate-200 bg-card text-slate-700',
  PLANNED: 'border-blue-200 bg-blue-50/40 text-blue-700',
  IN_PROGRESS: 'border-blue-200 bg-blue-50 text-blue-700',
  NEEDS_INFO: 'border-red-200 bg-red-50 text-red-700',
  IN_REVIEW: 'border-amber-200 bg-amber-50 text-amber-800',
  RETURNED: 'border-orange-200 bg-orange-50 text-orange-700',
  CLOSED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  REOPENED: 'border-purple-200 bg-purple-50 text-purple-700',
};

export const BUG_PRIORITY_DOT_CLASS: Record<BugDetailsDtoPriority, string> = {
  CRITICAL: 'bg-red-500',
  HIGH: 'bg-amber-500',
  MEDIUM: 'bg-slate-500',
  LOW: 'bg-slate-300',
};

export const BUG_PRIORITY_WEIGHT: Record<BugDetailsDtoPriority, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export const BUG_RESOLUTION_LABELS_RU: Record<BugDetailsDtoResolution, string> =
  {
    FIXED: 'Исправлено',
    NOT_A_BUG: 'Не дефект',
    DUPLICATE: 'Дубликат',
    CANNOT_REPRODUCE: 'Не воспроизводится',
  };

export const BUG_LINK_TYPE_LABELS_RU: Record<BugLinkDtoLinkType, string> = {
  RELATES_TO: 'Связано',
  BLOCKS: 'Блокирует',
  DUPLICATES: 'Дубликат',
};

export const BUG_LINK_TYPE_BADGE_CLASS: Record<BugLinkDtoLinkType, string> = {
  RELATES_TO: 'border-slate-200 bg-slate-50 text-slate-600',
  BLOCKS: 'border-red-200 bg-red-50 text-red-700',
  DUPLICATES: 'border-amber-200 bg-amber-50 text-amber-800',
};

export const RELEASE_STATUS_LABELS_RU: Record<ReleaseShortDtoStatus, string> = {
  PLANNED: 'Черновик',
  RELEASED: 'Опубликован',
};

export const MAX_ATTACHMENT_SIZE_BYTES = 20 * 1024 * 1024;

export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  'png',
  'jpg',
  'jpeg',
  'mp4',
  'txt',
  'log',
  'pdf',
  'zip',
] as const;

export function formatShortDate(value?: string | null): string {
  if (!value) {
    return 'Без срока';
  }

  const date = parseCalendarDate(value);
  if (!date) {
    return value;
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(value?: string | null): string {
  if (!value) {
    return '—';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortName(user?: UserShortDto | null): string {
  const fullName = user?.fullName?.trim();
  if (!fullName) {
    return user?.email ?? 'Без исполнителя';
  }

  const parts = fullName.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}. ${parts[1]}`;
  }

  return fullName;
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} МБ`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

export function validateAttachmentFile(file: File): string | null {
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return `превышен лимит 20 МБ`;
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (
    !ALLOWED_ATTACHMENT_EXTENSIONS.includes(
      ext as (typeof ALLOWED_ATTACHMENT_EXTENSIONS)[number],
    )
  ) {
    return 'формат запрещён';
  }

  return null;
}

/**
 * Formats ISO date string as "DD.MM · HH:mm" for comments and history timeline.
 */
export function formatShortDateTime(value?: string | null): string {
  if (!value) {
    return '—';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const datePart = new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
  }).format(date);
  const timePart = new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);

  return `${datePart} · ${timePart}`;
}

/**
 * Returns up to two uppercase initials for user avatar badges.
 */
export function getUserInitials(user?: UserShortDto | null): string {
  const fullName = user?.fullName?.trim();
  if (fullName) {
    const parts = fullName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return fullName.slice(0, 2).toUpperCase();
  }

  const email = user?.email?.trim();
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }

  return '??';
}

/**
 * Extracts a short MR/PR label from a merge request URL when possible.
 */
export function parseMergeRequestLabel(url?: string | null): string {
  if (!url) {
    return 'Merge Request';
  }

  const gitlabMatch = url.match(/\/merge_requests\/(\d+)/i);
  if (gitlabMatch?.[1]) {
    return `MR !${gitlabMatch[1]}`;
  }

  const githubMatch = url.match(/\/pull\/(\d+)/i);
  if (githubMatch?.[1]) {
    return `PR #${githubMatch[1]}`;
  }

  return 'Merge Request';
}

function translateHistoryValue(
  fieldName: string,
  value?: string | null,
): string {
  if (!value) {
    return '—';
  }

  if (fieldName === 'status') {
    return BUG_STATUS_LABELS_RU[value as BugDetailsDtoStatus] ?? value;
  }

  if (fieldName === 'priority') {
    return BUG_PRIORITY_LABELS_RU[value as BugDetailsDtoPriority] ?? value;
  }

  if (fieldName === 'resolution') {
    return BUG_RESOLUTION_LABELS_RU[value as BugDetailsDtoResolution] ?? value;
  }

  return value;
}

/**
 * Formats a bug history entry into a readable Russian event description.
 */
export function formatHistoryEntry(entry: BugHistoryEntryDto): string {
  const field = entry.fieldName ?? '';
  const oldVal = translateHistoryValue(field, entry.oldValue);
  const newVal = translateHistoryValue(field, entry.newValue);

  switch (field) {
    case 'status':
      if (!entry.oldValue && entry.newValue === 'NEW') {
        return 'Создан · Новый';
      }
      return `Статус: ${oldVal} → ${newVal}`;
    case 'priority':
      return `Приоритет: ${oldVal} → ${newVal}`;
    case 'deadline':
      return entry.newValue
        ? `Дедлайн: ${formatShortDate(entry.newValue)}`
        : 'Дедлайн снят';
    case 'targetRelease':
      return entry.newValue
        ? `План-релиз: ${entry.newValue}`
        : 'План-релиз снят';
    case 'fixedInRelease':
      return entry.newValue
        ? `Исправлен в релизе: ${entry.newValue}`
        : 'Релиз исправления снят';
    case 'assignee':
      return entry.newValue
        ? `Исполнитель: ${entry.newValue}`
        : 'Исполнитель снят';
    case 'resolution':
      return entry.newValue ? `Резолюция: ${newVal}` : 'Резолюция снята';
    case 'commits':
      return entry.newValue
        ? `Привязан коммит/MR: ${entry.newValue}`
        : `Отвязан коммит/MR: ${entry.oldValue ?? ''}`;
    case 'title':
      return `Заголовок обновлён`;
    case 'description':
      return 'Описание обновлено';
    case 'stepsToReproduce':
      return 'Шаги воспроизведения обновлены';
    case 'environment':
      return `Окружение: ${newVal}`;
    case 'expectedResult':
      return 'Ожидаемый результат обновлён';
    case 'actualResult':
      return 'Фактический результат обновлён';
    case 'component':
      return `Компонент: ${oldVal} → ${newVal}`;
    case 'labels':
      return entry.newValue ? `Метки: ${entry.newValue}` : 'Метки очищены';
    default:
      return `${field || 'Изменение'}: ${oldVal} → ${newVal}`;
  }
}

/**
 * Downloads an attachment as a binary blob and triggers browser file save.
 */
export async function downloadAttachmentBlob(
  attachmentId: string,
  fileName: string,
): Promise<void> {
  const data = (await downloadAttachment(attachmentId, {
    responseType: 'blob',
  })) as unknown;
  const blob = data instanceof Blob ? data : new Blob([String(data)]);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName || 'attachment';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function getDaysSince(value?: string | null): number | null {
  if (!value) {
    return null;
  }
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) {
    return null;
  }
  const diffMs = Date.now() - timestamp;
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * Counts how many times a bug was returned for rework based on status history.
 */
export function countBugReturns(entries?: BugHistoryEntryDto[]): number {
  if (!entries?.length) {
    return 0;
  }
  return entries.filter(
    (entry) => entry.fieldName === 'status' && entry.newValue === 'RETURNED',
  ).length;
}

/**
 * Returns the latest timestamp when the bug transitioned to CLOSED status.
 */
export function getLatestClosedAt(
  entries?: BugHistoryEntryDto[],
): string | null {
  if (!entries?.length) {
    return null;
  }

  let latest: string | null = null;
  let latestMs = -Infinity;

  for (const entry of entries) {
    if (
      entry.fieldName === 'status' &&
      entry.newValue === 'CLOSED' &&
      entry.createdAt
    ) {
      const ms = new Date(entry.createdAt).getTime();
      if (!Number.isNaN(ms) && ms > latestMs) {
        latestMs = ms;
        latest = entry.createdAt;
      }
    }
  }

  return latest;
}
