import type {
  BugDetailsDtoPriority,
  BugDetailsDtoStatus,
  UserShortDto,
} from '@/api/generated/model';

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
