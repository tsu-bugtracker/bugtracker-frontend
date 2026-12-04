import type {
  BugDetailsDtoPriority,
  BugDetailsDtoStatus,
  ProjectDetailsDtoMyRole,
} from '@/api/generated/model';

export const ROLE_LABELS_RU: Record<ProjectDetailsDtoMyRole, string> = {
  TEAM_LEAD: 'Тимлид',
  DEVELOPER: 'Разработчик',
  TESTER: 'Тестировщик',
  OBSERVER: 'Наблюдатель',
};

export const BUG_STATUS_LABELS_RU: Record<BugDetailsDtoStatus, string> = {
  NEW: 'Новый',
  PLANNED: 'Спланирован',
  IN_PROGRESS: 'В работе',
  NEEDS_INFO: 'Требует уточнения',
  IN_REVIEW: 'На проверке',
  RETURNED: 'Возвращён',
  CLOSED: 'Закрыт',
  REOPENED: 'Переоткрыт',
};

export const BUG_PRIORITY_LABELS_RU: Record<BugDetailsDtoPriority, string> = {
  CRITICAL: 'Критический',
  HIGH: 'Высокий',
  MEDIUM: 'Средний',
  LOW: 'Низкий',
};

export function isObserver(role?: ProjectDetailsDtoMyRole | null): boolean {
  return role === 'OBSERVER';
}

export function canCreateBug(role?: ProjectDetailsDtoMyRole | null): boolean {
  return role === 'TESTER';
}

export function canPlanBug(role?: ProjectDetailsDtoMyRole | null): boolean {
  return role === 'TEAM_LEAD';
}

export function canTakeBugInWork(
  role?: ProjectDetailsDtoMyRole | null,
): boolean {
  return role === 'DEVELOPER';
}

export function canVerifyBug(role?: ProjectDetailsDtoMyRole | null): boolean {
  return role === 'TESTER';
}

export function canManageTeam(role?: ProjectDetailsDtoMyRole | null): boolean {
  return role === 'TEAM_LEAD';
}

export function canManageReleases(
  role?: ProjectDetailsDtoMyRole | null,
): boolean {
  return role === 'TEAM_LEAD';
}

export function canManageProjectSettings(
  role?: ProjectDetailsDtoMyRole | null,
): boolean {
  return role === 'TEAM_LEAD';
}
