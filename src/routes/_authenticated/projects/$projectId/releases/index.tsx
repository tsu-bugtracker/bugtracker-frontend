import { useMemo, useState } from 'react';
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { AlertCircle, PackagePlus } from 'lucide-react';
import { useListProjectBugs } from '@/api/generated/bugs/bugs';
import { useGetProject } from '@/api/generated/projects/projects';
import {
  useGetRelease,
  useListProjectReleases,
} from '@/api/generated/releases/releases';
import { CreateReleaseDialog } from '@/components/releases/create-release-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { parseApiError } from '@/lib/api-error';
import { ROLE_LABELS_RU, canManageReleases } from '@/lib/permissions';
import {
  RELEASE_STATUS_BADGE_CLASS,
  RELEASE_STATUS_LABELS,
  formatReleaseDate,
  formatReleaseVersion,
  isConfirmedFixBug,
  isOpenRiskBug,
  pluralizeRu,
} from '@/lib/release-ui';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/releases/',
)({
  component: ReleasesPage,
});

function ReleasesPage() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);

  const projectQuery = useGetProject(projectId);
  const releasesQuery = useListProjectReleases(projectId, {
    page: 0,
    size: 100,
  });

  const project = projectQuery.data;
  const releases = useMemo(
    () => releasesQuery.data?.items ?? [],
    [releasesQuery.data],
  );

  const canEdit =
    canManageReleases(project?.myRole) && project?.status === 'ACTIVE';

  const latestDraft = useMemo(
    () => releases.find((item) => item.status === 'PLANNED'),
    [releases],
  );

  const draftDetailsQuery = useGetRelease(latestDraft?.id ?? '', {
    query: {
      enabled: canEdit && Boolean(latestDraft?.id),
    },
  });

  const projectBugsQuery = useListProjectBugs(
    projectId,
    { page: 0, size: 100 },
    {
      query: {
        enabled: canEdit && Boolean(latestDraft?.id),
      },
    },
  );

  const existingVersions = useMemo(
    () =>
      releases
        .map((item) => item.version)
        .filter((item): item is string => Boolean(item)),
    [releases],
  );

  const draftSummary = useMemo(() => {
    const draftBugs = draftDetailsQuery.data?.bugs ?? [];
    const confirmedCount = draftBugs.filter(isConfirmedFixBug).length;
    const pendingCount = draftBugs.filter(
      (bug) => bug.status !== 'CLOSED',
    ).length;
    const allProjectBugs = projectBugsQuery.data?.items ?? [];
    const hasCriticalOrHighRisks = allProjectBugs.some(isOpenRiskBug);

    return {
      confirmedCount,
      pendingCount,
      totalCount: draftBugs.length,
      hasCriticalOrHighRisks,
    };
  }, [draftDetailsQuery.data, projectBugsQuery.data]);

  const handleCreated = (releaseId: string) => {
    void navigate({
      to: '/projects/$projectId/releases/$releaseId',
      params: { projectId, releaseId },
    });
  };

  if (projectQuery.isLoading || releasesQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <Skeleton className="h-4 w-36" />
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-4 w-72" />
          </div>
          <Skeleton className="h-9 w-36" />
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (projectQuery.isError || releasesQuery.isError) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <Alert variant="destructive">
          <AlertDescription>
            {parseApiError(projectQuery.error ?? releasesQuery.error).message}
          </AlertDescription>
        </Alert>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void projectQuery.refetch();
            void releasesQuery.refetch();
          }}
        >
          Повторить
        </Button>
      </div>
    );
  }

  const projectName = project?.name ?? 'Проект';
  const roleLabel = project?.myRole
    ? ROLE_LABELS_RU[project.myRole]
    : 'Участник';

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <nav className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          to="/projects/$projectId/bugs"
          params={{ projectId }}
          className="hover:text-foreground"
        >
          {projectName}
        </Link>
        <span>/</span>
        <span className="text-foreground">Релизы</span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {canEdit ? 'Релизы' : 'Релизы · только просмотр'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {canEdit
              ? `Планируйте состав и публикуйте версии проекта «${projectName}».`
              : project?.status === 'ARCHIVED'
                ? `${projectName} · архивный проект`
                : `${projectName} · роль: ${roleLabel}`}
          </p>
        </div>

        {canEdit && releases.length > 0 ? (
          <Button type="button" onClick={() => setCreateOpen(true)}>
            Создать релиз
          </Button>
        ) : null}
      </div>

      {releases.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-primary">
              <PackagePlus className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-lg font-semibold text-foreground">
              Релизов ещё нет
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {canEdit
                ? `Создайте черновик, чтобы запланировать выпуск проекта «${projectName}».`
                : 'Релизы появятся после создания первого черновика тимлидом.'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Релиз фиксирует версию, дату и состав исправлений.
            </p>
            {canEdit ? (
              <Button
                type="button"
                className="mt-6"
                onClick={() => setCreateOpen(true)}
              >
                Создать релиз
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="gap-0 py-0">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                      <th className="px-6 py-3.5">Версия</th>
                      <th className="px-4 py-3.5">Статус</th>
                      <th className="px-4 py-3.5">Дата выпуска</th>
                      <th className="px-4 py-3.5">Состав</th>
                      <th className="px-6 py-3.5 text-right">Действие</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {releases.map((release) => {
                      const status = release.status ?? 'PLANNED';
                      const versionLabel = formatReleaseVersion(
                        release.version,
                      );
                      const dateLabel = formatReleaseDate(
                        status === 'RELEASED'
                          ? (release.releasedAt ?? release.plannedDate)
                          : release.plannedDate,
                      );
                      const count = release.bugsCount ?? 0;
                      const compositionLabel =
                        status === 'RELEASED'
                          ? `${count} ${pluralizeRu(count, 'исправление', 'исправления', 'исправлений')}`
                          : `${count} ${pluralizeRu(count, 'баг', 'бага', 'багов')}`;

                      return (
                        <tr key={release.id} className="hover:bg-muted/20">
                          <td className="px-6 py-4 whitespace-nowrap">
                            {release.id ? (
                              <Link
                                to="/projects/$projectId/releases/$releaseId"
                                params={{ projectId, releaseId: release.id }}
                                className={
                                  status === 'PLANNED'
                                    ? 'font-semibold text-primary hover:underline'
                                    : 'font-semibold text-foreground hover:underline'
                                }
                              >
                                {versionLabel}
                              </Link>
                            ) : (
                              <span className="font-semibold">
                                {versionLabel}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <Badge
                              variant="outline"
                              className={RELEASE_STATUS_BADGE_CLASS[status]}
                            >
                              {RELEASE_STATUS_LABELS[status]}
                            </Badge>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-muted-foreground">
                            {dateLabel}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-foreground">
                            {compositionLabel}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            {release.id ? (
                              <Link
                                to="/projects/$projectId/releases/$releaseId"
                                params={{ projectId, releaseId: release.id }}
                                className="font-medium text-primary hover:underline"
                              >
                                {status === 'PLANNED'
                                  ? 'Открыть'
                                  : 'Открыть changelog'}
                              </Link>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {canEdit && latestDraft?.id ? (
            <Card className="gap-4 py-5">
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-foreground">
                    Ближайший выпуск ·{' '}
                    {formatReleaseVersion(latestDraft.version)}
                  </h2>
                  <Badge
                    variant="outline"
                    className={RELEASE_STATUS_BADGE_CLASS.PLANNED}
                  >
                    Черновик
                  </Badge>
                </div>

                {draftDetailsQuery.isLoading ? (
                  <Skeleton className="h-7 w-80" />
                ) : (
                  <div className="flex flex-wrap items-center gap-6 text-sm">
                    <div>
                      <span className="text-lg font-bold text-foreground">
                        {draftSummary.confirmedCount}
                      </span>{' '}
                      <span className="text-muted-foreground">
                        {pluralizeRu(
                          draftSummary.confirmedCount,
                          'подтверждённое исправление',
                          'подтверждённых исправления',
                          'подтверждённых исправлений',
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-lg font-bold text-foreground">
                        {draftSummary.pendingCount}
                      </span>{' '}
                      <span className="text-muted-foreground">
                        {pluralizeRu(
                          draftSummary.pendingCount,
                          'изменение ожидает проверки',
                          'изменения ожидают проверки',
                          'изменений ожидают проверки',
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-lg font-bold text-foreground">
                        {draftSummary.totalCount}
                      </span>{' '}
                      <span className="text-muted-foreground">
                        {pluralizeRu(
                          draftSummary.totalCount,
                          'баг в составе',
                          'бага в составе',
                          'багов в составе',
                        )}
                      </span>
                    </div>
                  </div>
                )}

                {draftSummary.hasCriticalOrHighRisks ? (
                  <Alert className="items-center border-amber-200 bg-amber-50/70 text-amber-900 [&>svg]:translate-y-0 [&>svg]:text-amber-600">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription className="text-amber-900">
                      Есть незакрытые баги уровня «Критический» / «Высокий». При
                      выпуске потребуется явное подтверждение рисков.
                    </AlertDescription>
                  </Alert>
                ) : null}

                <div>
                  <Button asChild>
                    <Link
                      to="/projects/$projectId/releases/$releaseId"
                      params={{ projectId, releaseId: latestDraft.id }}
                    >
                      Продолжить подготовку
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {!canEdit ? (
            <Card className="gap-4 py-5">
              <CardContent className="space-y-1">
                <h2 className="text-sm font-semibold text-foreground">
                  Только просмотр
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {project?.status === 'ARCHIVED'
                    ? 'Проект находится в архиве — создание и редактирование релизов недоступно.'
                    : 'Редактировать черновики и выпускать релизы может только тимлид.'}
                </p>
              </CardContent>
            </Card>
          ) : null}
        </>
      )}

      <CreateReleaseDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        projectId={projectId}
        existingVersions={existingVersions}
        onCreated={handleCreated}
      />
    </div>
  );
}
