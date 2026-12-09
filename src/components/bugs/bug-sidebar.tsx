import { Clock, Pencil } from 'lucide-react';
import type {
  BugDetailsDto,
  ProjectDetailsDtoMyRole,
  SubscriptionDto,
} from '@/api/generated/model';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  BUG_RESOLUTION_LABELS_RU,
  BUG_STATUS_BADGE_CLASS,
  RELEASE_STATUS_LABELS_RU,
  formatShortDate,
  formatShortName,
} from '@/lib/bug-ui';
import {
  BUG_PRIORITY_LABELS_RU,
  BUG_STATUS_LABELS_RU,
  ROLE_LABELS_RU,
} from '@/lib/permissions';

interface BugSidebarProps {
  bug: BugDetailsDto;
  role?: ProjectDetailsDtoMyRole | null;
  isArchived: boolean;
  activeTab: 'discussion' | 'history';
  subscription?: SubscriptionDto;
  subscriptionPending: boolean;
  onToggleSubscription: () => void;
  onOpenEdit: () => void;
}

export function BugSidebar({
  bug,
  role,
  isArchived,
  activeTab,
  subscription,
  subscriptionPending,
  onToggleSubscription,
  onOpenEdit,
}: BugSidebarProps) {
  const isObserver = role === 'OBSERVER';

  let planFootnote = 'Приоритет, релиз и срок меняет тимлид.';
  if (activeTab === 'history') {
    planFootnote = 'История доступна всем участникам проекта.';
  } else if (isArchived) {
    planFootnote = 'Проект в архиве — данные только для чтения.';
  } else if (isObserver) {
    planFootnote = 'Только просмотр: изменения вносит тимлид.';
  }

  return (
    <div className="space-y-4">
      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle className="text-base">План исправления</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Статус</span>
            {bug.status ? (
              <Badge
                variant="outline"
                className={BUG_STATUS_BADGE_CLASS[bug.status]}
              >
                {BUG_STATUS_LABELS_RU[bug.status]}
              </Badge>
            ) : (
              <span>—</span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Приоритет</span>
            <span className="font-medium">
              {bug.priority ? BUG_PRIORITY_LABELS_RU[bug.priority] : '—'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Ответственный</span>
            <span className="font-medium">
              {bug.assignee ? formatShortName(bug.assignee) : 'Не назначен'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Дедлайн</span>
            {bug.overdue && bug.deadline ? (
              <span className="inline-flex items-center gap-1 font-medium text-red-600">
                <Clock className="size-3.5" />
                {formatShortDate(bug.deadline)} · Просрочен
              </span>
            ) : (
              <span className="font-medium">
                {bug.deadline ? formatShortDate(bug.deadline) : '—'}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">План-релиз</span>
            <span className="font-medium">
              {bug.targetRelease?.version
                ? `${bug.targetRelease.version}${
                    bug.targetRelease.status
                      ? ` · ${RELEASE_STATUS_LABELS_RU[bug.targetRelease.status]}`
                      : ''
                  }`
                : '—'}
            </span>
          </div>

          {bug.fixPlan?.rationale && (
            <div className="space-y-1 pt-1">
              <span className="text-xs text-muted-foreground">Основание</span>
              <p className="text-sm text-foreground">{bug.fixPlan.rationale}</p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Резолюция</span>
            <span className="font-medium">
              {bug.resolution ? BUG_RESOLUTION_LABELS_RU[bug.resolution] : '—'}
            </span>
          </div>

          <p className="border-t pt-3 text-xs text-muted-foreground">
            {planFootnote}
          </p>
        </CardContent>
      </Card>

      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle className="text-base">Метки и компонент</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(bug.labels ?? []).length > 0 ? (
              [...(bug.labels ?? [])]
                .sort((a, b) =>
                  (a.name ?? '').localeCompare(b.name ?? '', 'ru', {
                    sensitivity: 'base',
                  }),
                )
                .map((label) => (
                  <Badge key={label.id ?? label.name} variant="secondary">
                    #{label.name}
                  </Badge>
                ))
            ) : (
              <span className="text-xs text-muted-foreground">
                Метки не заданы
              </span>
            )}
          </div>

          <div className="space-y-0.5">
            <p className="text-xs text-muted-foreground">Компонент</p>
            <p className="text-sm font-medium">
              {bug.component?.name ?? 'Не указан'}
            </p>
          </div>
        </CardContent>
      </Card>

      {activeTab === 'discussion' && (
        <>
          <Card className="gap-4 py-5">
            <CardHeader>
              <CardTitle className="text-base">Подписчики</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {isArchived ? (
                <p className="text-xs text-muted-foreground">
                  Подписки недоступны в архиве.
                </p>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    {subscription
                      ? 'Вы подписаны на обновления этого бага.'
                      : 'Вы не подписаны на обновления этого бага.'}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={subscriptionPending}
                    onClick={onToggleSubscription}
                  >
                    {subscription ? 'Отписаться' : 'Подписаться'}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          {!isArchived && (
            <Card className="gap-4 py-5">
              <CardHeader>
                <CardTitle className="text-base">Действия</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {isObserver ? (
                  <p className="text-xs text-muted-foreground">
                    Вы — наблюдатель. Доступен просмотр бага, истории и
                    обсуждения. Менять статус, план и состав исполнителей
                    нельзя.
                  </p>
                ) : role === 'TESTER' ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={onOpenEdit}
                    >
                      <Pencil className="size-3.5" />
                      Редактировать описание
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      Переходы по жизненному циклу бага будут добавлены на
                      следующем шаге.
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Роль: {role ? ROLE_LABELS_RU[role] : 'Участник'}. Переходы
                    по жизненному циклу бага будут добавлены на следующем шаге.
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
