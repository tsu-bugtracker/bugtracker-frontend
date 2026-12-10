import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Info, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import {
  useGetBug,
  useGetBugHistory,
  useListAttachments,
  useListComments,
} from '@/api/generated/bugs/bugs';
import type { AttachmentDto } from '@/api/generated/model';
import {
  getListSubscriptionsQueryKey,
  useCreateSubscription,
  useDeleteSubscription,
  useListSubscriptions,
} from '@/api/generated/notifications/notifications';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import { useGetMyTasks } from '@/api/generated/planning/planning';
import { useGetProject, useListTeam } from '@/api/generated/projects/projects';
import { BugAttachmentsCard } from '@/components/bugs/bug-attachments-card';
import { BugClarifyCard } from '@/components/bugs/bug-clarify-card';
import { BugCommitsCard } from '@/components/bugs/bug-commits-card';
import { BugDiscussionSection } from '@/components/bugs/bug-discussion-section';
import { BugEditDialog } from '@/components/bugs/bug-edit-dialog';
import { BugLinksCard } from '@/components/bugs/bug-links-card';
import { BugReopenCard } from '@/components/bugs/bug-reopen-card';
import { BugSidebar } from '@/components/bugs/bug-sidebar';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { parseApiError } from '@/lib/api-error';
import {
  BUG_PRIORITY_DOT_CLASS,
  BUG_STATUS_BADGE_CLASS,
  countBugReturns,
  formatDateTime,
  formatShortDate,
  formatShortName,
  getLatestClosedAt,
} from '@/lib/bug-ui';
import {
  BUG_PRIORITY_LABELS_RU,
  BUG_STATUS_LABELS_RU,
} from '@/lib/permissions';
import { cn } from '@/lib/utils';

type BugTab = 'discussion' | 'history';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/bugs/$bugId/',
)({
  validateSearch: (search: Record<string, unknown>): { tab?: BugTab } => {
    return search.tab === 'history' ? { tab: 'history' } : {};
  },
  component: BugDetailsPage,
});

function parseEnvironmentTags(environment?: string | null): string[] {
  if (!environment?.trim()) {
    return [];
  }
  return environment
    .split(/[,;\n·]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function BugDetailsPage() {
  const { projectId, bugId } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();

  const activeTab: BugTab = tab === 'history' ? 'history' : 'discussion';
  const [historyPage, setHistoryPage] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);

  const projectQuery = useGetProject(projectId);
  const bugQuery = useGetBug(bugId);
  const attachmentsQuery = useListAttachments(bugId);
  const commentsQuery = useListComments(bugId, { page: 0, size: 100 });
  const historyQuery = useGetBugHistory(bugId, { page: historyPage, size: 50 });
  const subscriptionsQuery = useListSubscriptions();
  const profileQuery = useGetCurrentProfile();
  const currentUserId = profileQuery.data?.id;

  const createSubscriptionMutation = useCreateSubscription();
  const deleteSubscriptionMutation = useDeleteSubscription();

  const project = projectQuery.data;
  const bug = bugQuery.data;
  const role = project?.myRole;
  const isArchived = project?.status === 'ARCHIVED';

  const myTasksQuery = useGetMyTasks(
    { projectId, size: 100 },
    {
      query: {
        enabled: role === 'DEVELOPER' && !isArchived,
      },
    },
  );
  const membersQuery = useListTeam(projectId, {
    query: {
      enabled: role === 'TEAM_LEAD' && !isArchived,
    },
  });

  const overdueMyTasksCount = (myTasksQuery.data?.items ?? []).filter(
    (item) => item.overdue,
  ).length;
  const developers = (membersQuery.data?.members ?? []).filter(
    (member) => member.role === 'DEVELOPER' && member.status === 'ACTIVE',
  );

  const bugSubscription = (subscriptionsQuery.data ?? []).find(
    (item) => item.targetType === 'BUG' && item.targetId === bugId,
  );

  const handleTabChange = (nextTab: BugTab) => {
    void navigate({
      search: nextTab === 'history' ? { tab: 'history' } : {},
      replace: true,
    });
  };

  const handleToggleSubscription = async () => {
    try {
      if (bugSubscription?.id) {
        await deleteSubscriptionMutation.mutateAsync({
          subscriptionId: bugSubscription.id,
        });
        toast.success('Вы отписались от обновлений бага');
      } else {
        await createSubscriptionMutation.mutateAsync({
          data: { targetType: 'BUG', targetId: bugId },
        });
        toast.success('Вы подписались на обновления бага');
      }
      await queryClient.invalidateQueries({
        queryKey: getListSubscriptionsQueryKey(),
      });
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось изменить подписку',
      );
    }
  };

  if (bugQuery.isPending || projectQuery.isPending) {
    return (
      <div className="p-6">
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-4 w-48" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-72" />
            <div className="flex gap-2 pt-1">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-4">
              <Skeleton className="h-56 w-full rounded-xl" />
              <Skeleton className="h-40 w-full rounded-xl" />
              <Skeleton className="h-44 w-full rounded-xl" />
            </div>
            <div className="space-y-4">
              <Skeleton className="h-64 w-full rounded-xl" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (bugQuery.isError || !bug) {
    return (
      <div className="p-6">
        <div className="mx-auto max-w-3xl">
          <Card>
            <CardHeader>
              <CardTitle>Не удалось загрузить баг</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {parseApiError(bugQuery.error).message ||
                  'Карточка бага не найдена или недоступна.'}
              </p>
              <Button asChild variant="outline" size="sm">
                <Link to="/projects/$projectId/bugs" params={{ projectId }}>
                  <ArrowLeft className="size-4" />
                  Вернуться к списку багов
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const projectName = project?.name ?? 'Проект';
  const envTags = parseEnvironmentTags(bug.environment);
  const returnsCount = countBugReturns(historyQuery.data?.items);
  const closedAt = getLatestClosedAt(historyQuery.data?.items);
  const canEditBug = !isArchived && role === 'TESTER';
  const canCollaborate =
    !isArchived &&
    (role === 'TESTER' || role === 'DEVELOPER' || role === 'TEAM_LEAD');

  const canDeleteAttachment = (attachment: AttachmentDto) =>
    !isArchived &&
    ((Boolean(currentUserId) && attachment.uploadedBy?.id === currentUserId) ||
      role === 'TEAM_LEAD');

  return (
    <div className="p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="space-y-2">
          <nav
            aria-label="Хлебные крошки"
            className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
          >
            <Link
              to="/projects/$projectId/bugs"
              params={{ projectId }}
              className="hover:text-foreground"
            >
              {projectName}
            </Link>
            <span>/</span>
            <Link
              to="/projects/$projectId/bugs"
              params={{ projectId }}
              className="hover:text-foreground"
            >
              Баги
            </Link>
            <span>/</span>
            {activeTab === 'history' ? (
              <>
                <button
                  type="button"
                  onClick={() => handleTabChange('discussion')}
                  className="hover:text-foreground"
                >
                  {bug.key ?? bugId}
                </button>
                <span>/</span>
                <span className="text-foreground">История</span>
              </>
            ) : (
              <span className="text-foreground">{bug.key ?? bugId}</span>
            )}
          </nav>

          {activeTab === 'history' ? (
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-tight">
                История {bug.key ?? bugId}
              </h1>
              <p className="text-sm text-muted-foreground">
                Все изменения сохраняются. События нельзя редактировать или
                удалять.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <h1 className="text-2xl font-bold tracking-tight">
                    {bug.title ?? 'Без названия'}
                  </h1>
                  <p className="text-xs text-muted-foreground">
                    {bug.key ?? bugId} · {formatShortName(bug.author)} · создан{' '}
                    {formatDateTime(bug.createdAt)}
                  </p>
                </div>
                {canEditBug && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditOpen(true)}
                  >
                    <Pencil className="size-3.5" />
                    Редактировать
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {bug.status && (
                  <Badge
                    variant="outline"
                    className={BUG_STATUS_BADGE_CLASS[bug.status]}
                  >
                    {BUG_STATUS_LABELS_RU[bug.status]}
                  </Badge>
                )}

                {bug.priority && (
                  <span className="inline-flex items-center gap-1.5 px-1 text-xs font-medium text-foreground">
                    <span
                      className={cn(
                        'size-2 rounded-full',
                        BUG_PRIORITY_DOT_CLASS[bug.priority],
                      )}
                    />
                    {BUG_PRIORITY_LABELS_RU[bug.priority]}
                  </span>
                )}

                {bug.overdue && bug.deadline && (
                  <Badge
                    variant="outline"
                    className="border-red-200 bg-red-50 text-red-700"
                  >
                    Просрочен · {formatShortDate(bug.deadline)}
                  </Badge>
                )}

                {bug.targetRelease?.version && (
                  <Badge
                    variant="outline"
                    className="border-blue-200 bg-blue-50 text-blue-700"
                  >
                    План-релиз {bug.targetRelease.version}
                  </Badge>
                )}
              </div>

              {isArchived && (
                <Alert className="border-border bg-muted/40">
                  <Info className="size-4 text-muted-foreground" />
                  <AlertDescription className="text-muted-foreground">
                    {projectName} архивирован. Описание, вложения, коммиты, план
                    и история доступны только для просмотра.
                  </AlertDescription>
                </Alert>
              )}

              {!isArchived &&
                role === 'DEVELOPER' &&
                bug.status !== 'CLOSED' &&
                bug.assignee?.id &&
                bug.assignee.id !== currentUserId && (
                  <Alert className="border-red-200 bg-red-50 text-red-900">
                    <Info className="size-4 text-red-600" />
                    <AlertDescription className="text-red-900">
                      Баг уже занят: ответственный —{' '}
                      {formatShortName(bug.assignee)}. Взять этот баг нельзя, но
                      можно подписаться и следить за изменениями.
                    </AlertDescription>
                  </Alert>
                )}
            </div>
          )}
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            {activeTab === 'discussion' && (
              <>
                <Card className="gap-4 py-5">
                  <CardHeader>
                    <CardTitle className="text-base">Описание</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <p className="whitespace-pre-wrap text-foreground">
                      {bug.description?.trim() || 'Описание не указано.'}
                    </p>

                    {bug.stepsToReproduce?.trim() && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-muted-foreground">
                          Шаги воспроизведения
                        </p>
                        <p className="whitespace-pre-wrap text-foreground">
                          {bug.stepsToReproduce}
                        </p>
                      </div>
                    )}

                    {(bug.expectedResult?.trim() ||
                      bug.actualResult?.trim()) && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-muted-foreground">
                            Ожидаемый результат
                          </p>
                          <p className="whitespace-pre-wrap text-foreground">
                            {bug.expectedResult?.trim() || '—'}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-muted-foreground">
                            Фактический результат
                          </p>
                          <p className="whitespace-pre-wrap text-foreground">
                            {bug.actualResult?.trim() || '—'}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <span className="text-xs text-muted-foreground">
                        Окружение
                      </span>
                      {envTags.length > 0 ? (
                        envTags.map((tag) => (
                          <Badge key={tag} variant="outline">
                            {tag}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Не указано
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <BugAttachmentsCard
                  bugId={bugId}
                  attachments={(attachmentsQuery.data ?? []).filter(
                    (item) => !item.commentId,
                  )}
                  isLoading={attachmentsQuery.isPending}
                  canUpload={canCollaborate}
                  canDeleteAttachment={canDeleteAttachment}
                />

                <BugCommitsCard
                  bugId={bugId}
                  commits={bug.commits ?? []}
                  canManageCommits={!isArchived && role === 'DEVELOPER'}
                />

                <BugLinksCard
                  projectId={projectId}
                  bugId={bugId}
                  links={bug.links ?? []}
                  canManageLinks={canCollaborate}
                />
              </>
            )}

            {activeTab === 'discussion' &&
              !isArchived &&
              role === 'TESTER' &&
              bug.status === 'NEEDS_INFO' && (
                <BugClarifyCard
                  bug={bug}
                  projectId={projectId}
                  latestQuestion={
                    (commentsQuery.data?.items ?? [])[
                      (commentsQuery.data?.items ?? []).length - 1
                    ]
                  }
                />
              )}

            {activeTab === 'discussion' &&
              !isArchived &&
              role === 'TESTER' &&
              bug.status === 'CLOSED' &&
              reopenOpen && (
                <BugReopenCard
                  bug={bug}
                  projectId={projectId}
                  closedAt={closedAt}
                  onCancel={() => setReopenOpen(false)}
                  onSuccess={() => setReopenOpen(false)}
                />
              )}

            <BugDiscussionSection
              bugId={bugId}
              activeTab={activeTab}
              onTabChange={handleTabChange}
              comments={commentsQuery.data?.items ?? []}
              commentsTotal={
                commentsQuery.data?.totalElements ?? bug.commentsCount ?? 0
              }
              commentsLoading={commentsQuery.isPending}
              historyEntries={historyQuery.data?.items ?? []}
              historyTotal={historyQuery.data?.totalElements ?? 0}
              historyLoading={historyQuery.isPending}
              historyPage={historyPage}
              historyTotalPages={historyQuery.data?.totalPages ?? 1}
              onHistoryPageChange={setHistoryPage}
              currentUserId={currentUserId}
              role={role}
              isArchived={isArchived}
              isClosed={bug.status === 'CLOSED'}
            />
          </div>

          <BugSidebar
            bug={bug}
            projectId={projectId}
            role={role}
            currentUserId={currentUserId}
            isArchived={isArchived}
            activeTab={activeTab}
            subscription={bugSubscription}
            subscriptionPending={
              createSubscriptionMutation.isPending ||
              deleteSubscriptionMutation.isPending
            }
            overdueMyTasksCount={overdueMyTasksCount}
            developers={developers}
            returnsCount={returnsCount}
            reopenOpen={reopenOpen}
            onToggleSubscription={handleToggleSubscription}
            onOpenEdit={() => setEditOpen(true)}
            onOpenReopen={() => setReopenOpen(true)}
          />
        </div>
      </div>

      {canEditBug && (
        <BugEditDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          projectId={projectId}
          bug={bug}
        />
      )}
    </div>
  );
}
