import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { AlertTriangle, Clock } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetBugHistoryQueryKey,
  getGetBugQueryKey,
  getListCommentsQueryKey,
  getListProjectBugsQueryKey,
  useRequestClarification,
} from '@/api/generated/bugs/bugs';
import type {
  BugDetailsDto,
  ProjectDetailsDtoMyRole,
  ProjectMemberDto,
  SubscriptionDto,
} from '@/api/generated/model';
import {
  getGetMyTasksQueryKey,
  getGetProjectBacklogQueryKey,
  useAssignBug,
  useTakeBugInWork,
} from '@/api/generated/planning/planning';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { parseApiError } from '@/lib/api-error';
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
} from '@/lib/permissions';

interface BugSidebarProps {
  bug: BugDetailsDto;
  projectId: string;
  role?: ProjectDetailsDtoMyRole | null;
  currentUserId?: string;
  isArchived: boolean;
  activeTab: 'discussion' | 'history';
  subscription?: SubscriptionDto;
  subscriptionPending: boolean;
  overdueMyTasksCount?: number;
  developers?: ProjectMemberDto[];
  returnsCount?: number;
  reopenOpen?: boolean;
  onToggleSubscription: () => void;
  onOpenEdit: () => void;
  onOpenReopen?: () => void;
}

export function BugSidebar({
  bug,
  projectId,
  role,
  currentUserId,
  isArchived,
  activeTab,
  subscription,
  subscriptionPending,
  overdueMyTasksCount = 0,
  developers = [],
  returnsCount = 0,
  reopenOpen = false,
  onToggleSubscription,
  onOpenEdit,
  onOpenReopen,
}: BugSidebarProps) {
  const queryClient = useQueryClient();
  const takeInWorkMutation = useTakeBugInWork();
  const requestClarificationMutation = useRequestClarification();
  const assignBugMutation = useAssignBug();

  const [clarifyMode, setClarifyMode] = useState(false);
  const [clarifyQuestion, setClarifyQuestion] = useState('');
  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string>(
    bug.assignee?.id ?? '',
  );

  const isObserver = role === 'OBSERVER';
  const bugId = bug.id ?? '';
  const status = bug.status;
  const isClosed = status === 'CLOSED';
  const isAssignedToMe =
    Boolean(currentUserId) && bug.assignee?.id === currentUserId;
  const isAssignedToOther =
    Boolean(bug.assignee?.id) && bug.assignee?.id !== currentUserId;

  let planFootnote = 'Приоритет, релиз и срок меняет тимлид.';
  if (activeTab === 'history') {
    planFootnote = 'История доступна всем участникам проекта.';
  } else if (isArchived) {
    planFootnote = 'Проект в архиве — данные только для чтения.';
  } else if (isObserver) {
    planFootnote = 'Только просмотр: изменения вносит тимлид.';
  } else if (status === 'IN_REVIEW') {
    planFootnote = 'Проверяет тестировщик: подтверждение закроет баг.';
  } else if (status === 'NEEDS_INFO') {
    planFootnote = 'Ответ тестировщика вернёт баг в работу.';
  } else if (isClosed) {
    planFootnote = 'Баг закрыт. Переоткрытие доступно тестировщику.';
  }

  const invalidateLifecycleQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bugId) }),
      queryClient.invalidateQueries({
        queryKey: getGetBugHistoryQueryKey(bugId),
      }),
      queryClient.invalidateQueries({
        queryKey: getListCommentsQueryKey(bugId),
      }),
      queryClient.invalidateQueries({
        queryKey: getListProjectBugsQueryKey(projectId),
      }),
      queryClient.invalidateQueries({
        queryKey: getGetProjectBacklogQueryKey(projectId),
      }),
      queryClient.invalidateQueries({ queryKey: getGetMyTasksQueryKey() }),
    ]);
  };

  const handleTakeInWork = async () => {
    if (!bugId) return;
    try {
      await takeInWorkMutation.mutateAsync({ bugId });
      toast.success('Баг взят в работу');
      await invalidateLifecycleQueries();
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось взять баг в работу',
      );
    }
  };

  const handleRequestClarification = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!bugId || !clarifyQuestion.trim()) {
      toast.error('Введите вопрос тестировщику');
      return;
    }
    try {
      await requestClarificationMutation.mutateAsync({
        bugId,
        data: { question: clarifyQuestion.trim() },
      });
      toast.success('Запрос уточнения отправлен тестировщику');
      setClarifyQuestion('');
      setClarifyMode(false);
      await invalidateLifecycleQueries();
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось запросить уточнение',
      );
    }
  };

  const handleAssignDeveloper = async () => {
    if (!bugId || !selectedAssigneeId) return;
    try {
      await assignBugMutation.mutateAsync({
        bugId,
        data: { assigneeId: selectedAssigneeId },
      });
      toast.success('Исполнитель назначен');
      await invalidateLifecycleQueries();
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось назначить исполнителя',
      );
    }
  };

  const canTakeInWork =
    role === 'DEVELOPER' &&
    (status === 'NEW' ||
      status === 'PLANNED' ||
      status === 'REOPENED' ||
      status === 'RETURNED') &&
    (!bug.assignee?.id || isAssignedToMe);

  const canSendToReview =
    role === 'DEVELOPER' &&
    (status === 'IN_PROGRESS' || status === 'RETURNED') &&
    isAssignedToMe;

  const canRequestClarification =
    role === 'DEVELOPER' && status === 'IN_PROGRESS' && isAssignedToMe;

  return (
    <div className="space-y-4">
      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle className="text-base">План исправления</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Статус</span>
            {status ? (
              <Badge
                variant="outline"
                className={BUG_STATUS_BADGE_CLASS[status]}
              >
                {BUG_STATUS_LABELS_RU[status]}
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

          {bug.fixedInRelease?.version && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Исправлено в</span>
              <span className="font-medium">
                {bug.fixedInRelease.version}
                {bug.fixedInRelease.status
                  ? ` · ${RELEASE_STATUS_LABELS_RU[bug.fixedInRelease.status]}`
                  : ''}
              </span>
            </div>
          )}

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

          {returnsCount > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Возвраты</span>
              <span className="font-medium">{returnsCount}</span>
            </div>
          )}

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
                {isObserver && (
                  <p className="text-xs text-muted-foreground">
                    Вы — наблюдатель. Доступен просмотр бага, истории и
                    обсуждения. Менять статус, план и состав исполнителей
                    нельзя.
                  </p>
                )}

                {role === 'DEVELOPER' && (
                  <>
                    {canTakeInWork && (
                      <div className="space-y-2.5">
                        {overdueMyTasksCount > 0 && (
                          <Alert className="border-amber-200 bg-amber-50 text-amber-900">
                            <AlertTriangle className="size-4 text-amber-600" />
                            <AlertDescription className="text-xs text-amber-900">
                              У вас {overdueMyTasksCount}{' '}
                              {overdueMyTasksCount === 1
                                ? 'просроченная задача'
                                : 'просроченных задач'}
                              .
                            </AlertDescription>
                          </Alert>
                        )}
                        <Button
                          type="button"
                          className="w-full"
                          disabled={takeInWorkMutation.isPending}
                          onClick={handleTakeInWork}
                        >
                          {takeInWorkMutation.isPending
                            ? 'Назначение...'
                            : overdueMyTasksCount > 0
                              ? 'Продолжить и взять'
                              : 'Взять в работу'}
                        </Button>
                      </div>
                    )}

                    {canSendToReview && !clarifyMode && (
                      <Button asChild className="w-full">
                        <Link
                          to="/projects/$projectId/bugs/$bugId/fix"
                          params={{ projectId, bugId }}
                        >
                          Передать на проверку
                        </Link>
                      </Button>
                    )}

                    {canRequestClarification && !clarifyMode && (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        onClick={() => setClarifyMode(true)}
                      >
                        Запросить уточнение
                      </Button>
                    )}

                    {clarifyMode && (
                      <form
                        onSubmit={handleRequestClarification}
                        className="space-y-3"
                      >
                        <div className="space-y-2">
                          <Label htmlFor="clarify-question">
                            Вопрос тестировщику *
                          </Label>
                          <Textarea
                            id="clarify-question"
                            rows={3}
                            value={clarifyQuestion}
                            onChange={(event) =>
                              setClarifyQuestion(event.target.value)
                            }
                            placeholder="Какие точные шаги или сборка?"
                            required
                          />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Статус изменится на «Требует уточнения». Тестировщик
                          получит уведомление.
                        </p>
                        <div className="flex flex-col gap-2">
                          <Button
                            type="submit"
                            className="w-full"
                            disabled={
                              requestClarificationMutation.isPending ||
                              !clarifyQuestion.trim()
                            }
                          >
                            {requestClarificationMutation.isPending
                              ? 'Отправка...'
                              : 'Запросить уточнение'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={() => {
                              setClarifyMode(false);
                              setClarifyQuestion('');
                            }}
                          >
                            Отмена
                          </Button>
                        </div>
                      </form>
                    )}

                    {!canTakeInWork &&
                      !canSendToReview &&
                      !canRequestClarification && (
                        <p className="text-xs text-muted-foreground">
                          {isClosed
                            ? 'Баг закрыт.'
                            : isAssignedToOther
                              ? `Баг занят другим разработчиком (${formatShortName(bug.assignee)}).`
                              : status === 'IN_REVIEW'
                                ? 'Баг находится на проверке у тестировщика.'
                                : status === 'NEEDS_INFO'
                                  ? 'Ожидается ответ тестировщика.'
                                  : 'Нет доступных действий для текущего статуса.'}
                        </p>
                      )}
                  </>
                )}

                {role === 'TEAM_LEAD' && (
                  <>
                    {!isClosed ? (
                      <div className="space-y-3">
                        <Button asChild className="w-full">
                          <Link
                            to="/projects/$projectId/bugs/$bugId/plan"
                            params={{ projectId, bugId }}
                          >
                            {bug.fixPlan
                              ? 'Изменить план'
                              : 'Планировать исправление'}
                          </Link>
                        </Button>

                        {developers.length > 0 && (
                          <div className="space-y-2 border-t pt-3">
                            <Label className="text-xs text-muted-foreground">
                              Быстрое назначение
                            </Label>
                            <Select
                              value={selectedAssigneeId}
                              onValueChange={setSelectedAssigneeId}
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Выберите разработчика" />
                              </SelectTrigger>
                              <SelectContent>
                                {developers.map((member) =>
                                  member.user?.id ? (
                                    <SelectItem
                                      key={member.user.id}
                                      value={member.user.id}
                                    >
                                      {formatShortName(member.user)}
                                    </SelectItem>
                                  ) : null,
                                )}
                              </SelectContent>
                            </Select>
                            <Button
                              type="button"
                              variant="outline"
                              className="w-full"
                              disabled={
                                assignBugMutation.isPending ||
                                !selectedAssigneeId ||
                                selectedAssigneeId === bug.assignee?.id
                              }
                              onClick={handleAssignDeveloper}
                            >
                              {assignBugMutation.isPending
                                ? 'Назначение...'
                                : 'Назначить'}
                            </Button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Баг закрыт. Планирование недоступно.
                      </p>
                    )}
                  </>
                )}

                {role === 'TESTER' && (
                  <div className="space-y-2">
                    {status === 'IN_REVIEW' && (
                      <>
                        <Button asChild className="w-full">
                          <Link
                            to="/projects/$projectId/bugs/$bugId/verify"
                            params={{ projectId, bugId }}
                            search={{ mode: 'confirm' }}
                          >
                            Подтвердить исправление
                          </Link>
                        </Button>
                        <Button asChild variant="outline" className="w-full">
                          <Link
                            to="/projects/$projectId/bugs/$bugId/verify"
                            params={{ projectId, bugId }}
                            search={{ mode: 'return' }}
                          >
                            Вернуть на доработку
                          </Link>
                        </Button>
                      </>
                    )}

                    {!isClosed && (
                      <>
                        <Button
                          type="button"
                          variant={status === 'NEW' ? 'default' : 'outline'}
                          className="w-full"
                          onClick={onOpenEdit}
                        >
                          Редактировать описание
                        </Button>
                        <Button asChild variant="outline" className="w-full">
                          <Link
                            to="/projects/$projectId/bugs/$bugId/verify"
                            params={{ projectId, bugId }}
                            search={{ mode: 'close' }}
                          >
                            Закрыть без исправления
                          </Link>
                        </Button>
                      </>
                    )}

                    {status === 'NEEDS_INFO' && (
                      <p className="text-xs text-muted-foreground">
                        Заполните форму «Уточнение по багу» в основной колонке.
                      </p>
                    )}

                    {isClosed && !reopenOpen && (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        onClick={onOpenReopen}
                      >
                        Переоткрыть
                      </Button>
                    )}

                    {isClosed && reopenOpen && (
                      <p className="text-xs text-muted-foreground">
                        Заполните форму переоткрытия в основной колонке.
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
