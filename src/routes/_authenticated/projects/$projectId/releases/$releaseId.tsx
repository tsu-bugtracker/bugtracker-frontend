import { useEffect, useMemo, useState } from 'react';
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useListProjectBugs } from '@/api/generated/bugs/bugs';
import type { BugSummaryDto } from '@/api/generated/model';
import { useGetProject } from '@/api/generated/projects/projects';
import {
  getGetReleaseQueryKey,
  getListProjectReleasesQueryKey,
  useGetRelease,
  useListProjectReleases,
  usePublishRelease,
  useSetReleaseBugs,
  useUpdateRelease,
} from '@/api/generated/releases/releases';
import { CreateReleaseDialog } from '@/components/releases/create-release-dialog';
import { DeleteReleaseDialog } from '@/components/releases/delete-release-dialog';
import { ReleaseChangelogView } from '@/components/releases/release-changelog-view';
import { ReleasePublishFlow } from '@/components/releases/release-publish-flow';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { parseApiError } from '@/lib/api-error';
import {
  BUG_PRIORITY_DOT_CLASS,
  BUG_RESOLUTION_LABELS_RU,
} from '@/lib/bug-ui';
import {
  BUG_PRIORITY_LABELS_RU,
  BUG_STATUS_LABELS_RU,
  canManageReleases,
} from '@/lib/permissions';
import {
  RELEASE_STATUS_BADGE_CLASS,
  buildPublishReleaseNotes,
  formatReleaseDate,
  formatReleaseVersion,
  isClosedNonFixedBug,
  isConfirmedFixBug,
  isOpenRiskBug,
  suggestNextVersion,
} from '@/lib/release-ui';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/releases/$releaseId',
)({
  component: ReleaseDetailsPage,
});

function ReleaseDetailsPage() {
  const { projectId, releaseId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const projectQuery = useGetProject(projectId);
  const releaseQuery = useGetRelease(releaseId);
  const releasesListQuery = useListProjectReleases(projectId, {
    page: 0,
    size: 100,
  });

  const release = releaseQuery.data;
  const project = projectQuery.data;

  const projectBugsQuery = useListProjectBugs(
    projectId,
    { page: 0, size: 100 },
    {
      query: {
        enabled: release?.status === 'PLANNED',
      },
    },
  );

  const updateRelease = useUpdateRelease();
  const setReleaseBugs = useSetReleaseBugs();
  const publishRelease = usePublishRelease();

  const [version, setVersion] = useState('');
  const [plannedDate, setPlannedDate] = useState('');
  const [description, setDescription] = useState('');
  const [selectedBugIds, setSelectedBugIds] = useState<Set<string>>(new Set());
  const [bugSearch, setBugSearch] = useState('');
  const [formErrors, setFormErrors] = useState<{
    version?: string;
    plannedDate?: string;
  }>({});
  const [publishStep, setPublishStep] = useState<
    null | 'empty' | 'risks' | 'success'
  >(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [createNextOpen, setCreateNextOpen] = useState(false);

  const releaseSyncKey = `${release?.id ?? ''}:${release?.updatedAt ?? ''}`;

  useEffect(() => {
    if (!release) {
      return;
    }
    setVersion(release.version ?? '');
    setPlannedDate(release.plannedDate ?? '');
    setDescription(release.description ?? '');
    setSelectedBugIds(
      new Set(
        (release.bugs ?? [])
          .map((bug) => bug.id)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    setFormErrors({});
  }, [releaseSyncKey, release]);

  const canEdit =
    canManageReleases(project?.myRole) && project?.status === 'ACTIVE';

  const existingVersions = useMemo(
    () =>
      (releasesListQuery.data?.items ?? [])
        .map((item) => item.version)
        .filter((item): item is string => Boolean(item)),
    [releasesListQuery.data],
  );

  const otherVersions = useMemo(
    () =>
      new Set(
        (releasesListQuery.data?.items ?? [])
          .filter((item) => item.id !== releaseId)
          .map((item) => item.version?.trim().toLowerCase())
          .filter((item): item is string => Boolean(item)),
      ),
    [releasesListQuery.data, releaseId],
  );

  const allBugs = useMemo(() => {
    const map = new Map<string, BugSummaryDto>();
    for (const bug of projectBugsQuery.data?.items ?? []) {
      if (bug.id) {
        map.set(bug.id, bug);
      }
    }
    for (const bug of release?.bugs ?? []) {
      if (bug.id && !map.has(bug.id)) {
        map.set(bug.id, bug);
      }
    }
    return Array.from(map.values());
  }, [projectBugsQuery.data, release]);

  const filteredBugs = useMemo(() => {
    const query = bugSearch.trim().toLowerCase();
    if (!query) {
      return allBugs;
    }
    return allBugs.filter((bug) => {
      const key = (bug.key ?? '').toLowerCase();
      const title = (bug.title ?? '').toLowerCase();
      return key.includes(query) || title.includes(query);
    });
  }, [allBugs, bugSearch]);

  const {
    confirmedBugs,
    pendingBugs,
    closedNonFixedSelectedBugs,
    excludedBugs,
  } = useMemo(() => {
    const confirmed: BugSummaryDto[] = [];
    const pending: BugSummaryDto[] = [];
    const closedNonFixed: BugSummaryDto[] = [];
    const excluded: BugSummaryDto[] = [];

    for (const bug of filteredBugs) {
      const isSelected = Boolean(bug.id && selectedBugIds.has(bug.id));
      if (isSelected) {
        if (isConfirmedFixBug(bug)) {
          confirmed.push(bug);
        } else if (isClosedNonFixedBug(bug)) {
          closedNonFixed.push(bug);
        } else {
          pending.push(bug);
        }
      } else {
        excluded.push(bug);
      }
    }

    return {
      confirmedBugs: confirmed,
      pendingBugs: pending,
      closedNonFixedSelectedBugs: closedNonFixed,
      excludedBugs: excluded,
    };
  }, [filteredBugs, selectedBugIds]);

  const totalConfirmedCount = useMemo(
    () =>
      allBugs.filter(
        (bug) => bug.id && selectedBugIds.has(bug.id) && isConfirmedFixBug(bug),
      ).length,
    [allBugs, selectedBugIds],
  );

  const totalPendingCount = useMemo(
    () =>
      allBugs.filter(
        (bug) =>
          bug.id && selectedBugIds.has(bug.id) && bug.status !== 'CLOSED',
      ).length,
    [allBugs, selectedBugIds],
  );

  const openRiskBugs = useMemo(
    () =>
      allBugs
        .filter(isOpenRiskBug)
        .map((bug) => ({
          bug,
          included: Boolean(bug.id && selectedBugIds.has(bug.id)),
        })),
    [allBugs, selectedBugIds],
  );

  const toggleBug = (bugId: string) => {
    if (!canEdit) {
      return;
    }
    setSelectedBugIds((prev) => {
      const next = new Set(prev);
      if (next.has(bugId)) {
        next.delete(bugId);
      } else {
        next.add(bugId);
      }
      return next;
    });
  };

  const validateDraftForm = (): boolean => {
    const nextErrors: { version?: string; plannedDate?: string } = {};
    const trimmedVersion = version.trim();

    if (!trimmedVersion) {
      nextErrors.version = 'Укажите версию релиза';
    } else if (otherVersions.has(trimmedVersion.toLowerCase())) {
      const suggested = suggestNextVersion(trimmedVersion, existingVersions);
      nextErrors.version = `Версия ${trimmedVersion} уже существует; предложена ${suggested}`;
    }

    if (!plannedDate.trim()) {
      nextErrors.plannedDate = 'Укажите дату выпуска';
    }

    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const persistDraftChanges = async () => {
    const trimmedVersion = version.trim();
    const trimmedDescription = description.trim();
    const initialBugIds = new Set(
      (release?.bugs ?? [])
        .map((bug) => bug.id)
        .filter((id): id is string => Boolean(id)),
    );

    const metadataChanged =
      trimmedVersion !== (release?.version ?? '') ||
      plannedDate !== (release?.plannedDate ?? '') ||
      trimmedDescription !== (release?.description ?? '');

    const bugsChanged =
      selectedBugIds.size !== initialBugIds.size ||
      Array.from(selectedBugIds).some((id) => !initialBugIds.has(id));

    if (metadataChanged) {
      await updateRelease.mutateAsync({
        releaseId,
        data: {
          version: trimmedVersion,
          plannedDate,
          description: trimmedDescription || undefined,
        },
      });
    }

    if (bugsChanged) {
      await setReleaseBugs.mutateAsync({
        releaseId,
        data: { bugIds: Array.from(selectedBugIds) },
      });
    }
  };

  const handleSaveDraft = async () => {
    if (!validateDraftForm()) {
      return;
    }

    try {
      await persistDraftChanges();
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getGetReleaseQueryKey(releaseId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListProjectReleasesQueryKey(projectId),
        }),
      ]);
      toast.success(`Черновик ${formatReleaseVersion(version)} сохранён`);
    } catch (error) {
      const parsedError = parseApiError(error);
      if (parsedError.status === 409) {
        const suggested = suggestNextVersion(version.trim(), existingVersions);
        setFormErrors({
          version: `Версия ${version.trim()} уже существует; предложена ${suggested}`,
        });
        return;
      }
      toast.error(parsedError.message);
    }
  };

  const executePublish = async (options: {
    isEmpty: boolean;
    risksAccepted: boolean;
  }) => {
    try {
      await persistDraftChanges();
      const releaseNotes = buildPublishReleaseNotes({
        description,
        isEmpty: options.isEmpty,
        risksAccepted: options.risksAccepted,
        confirmedCount: totalConfirmedCount,
        pendingCount: totalPendingCount,
      });

      await publishRelease.mutateAsync({
        releaseId,
        data: releaseNotes ? { releaseNotes } : undefined,
      });

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getGetReleaseQueryKey(releaseId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListProjectReleasesQueryKey(projectId),
        }),
      ]);

      setPublishStep('success');
      toast.success(`Релиз ${formatReleaseVersion(version)} опубликован`);
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleStartPublish = () => {
    if (!validateDraftForm()) {
      return;
    }

    if (selectedBugIds.size === 0) {
      setPublishStep('empty');
      return;
    }

    if (openRiskBugs.length > 0) {
      setPublishStep('risks');
      return;
    }

    void executePublish({ isEmpty: false, risksAccepted: false });
  };

  if (projectQuery.isLoading || releaseQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 rounded-xl lg:col-span-2" />
          <Skeleton className="h-60 rounded-xl" />
        </div>
      </div>
    );
  }

  if (projectQuery.isError || releaseQuery.isError || !release) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Alert variant="destructive">
          <AlertDescription>
            {parseApiError(projectQuery.error ?? releaseQuery.error).message}
          </AlertDescription>
        </Alert>
        <Button asChild variant="outline">
          <Link to="/projects/$projectId/releases" params={{ projectId }}>
            К списку релизов
          </Link>
        </Button>
      </div>
    );
  }

  const projectName = project?.name ?? 'Проект';
  const isMutating =
    updateRelease.isPending ||
    setReleaseBugs.isPending ||
    publishRelease.isPending;

  if (publishStep !== null) {
    return (
      <ReleasePublishFlow
        mode={publishStep}
        projectId={projectId}
        projectName={projectName}
        releaseVersion={version || release.version}
        releaseDate={release.releasedAt ?? plannedDate}
        totalCount={selectedBugIds.size}
        confirmedCount={totalConfirmedCount}
        pendingCount={totalPendingCount}
        riskBugs={openRiskBugs}
        isSubmitting={isMutating}
        onBackToDraft={() => setPublishStep(null)}
        onConfirmPublish={() =>
          void executePublish({
            isEmpty: publishStep === 'empty',
            risksAccepted: publishStep === 'risks',
          })
        }
        onOpenChangelog={() => setPublishStep(null)}
        onBackToList={() =>
          void navigate({
            to: '/projects/$projectId/releases',
            params: { projectId },
          })
        }
      />
    );
  }

  if (release.status === 'RELEASED') {
    const nextVersion = suggestNextVersion(
      release.version ?? '1.0.0',
      existingVersions,
    );

    return (
      <>
        <ReleaseChangelogView
          projectId={projectId}
          projectName={projectName}
          release={release}
          canCreateNext={canEdit}
          onCreateNext={() => setCreateNextOpen(true)}
        />
        <CreateReleaseDialog
          open={createNextOpen}
          onOpenChange={setCreateNextOpen}
          projectId={projectId}
          existingVersions={existingVersions}
          defaultVersion={nextVersion}
          onCreated={(newReleaseId) =>
            void navigate({
              to: '/projects/$projectId/releases/$releaseId',
              params: { projectId, releaseId: newReleaseId },
            })
          }
        />
      </>
    );
  }

  const versionLabel = formatReleaseVersion(version || release.version);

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
        <Link
          to="/projects/$projectId/releases"
          params={{ projectId }}
          className="hover:text-foreground"
        >
          Релизы
        </Link>
        <span>/</span>
        <span className="text-foreground">{versionLabel}</span>
      </nav>

      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold tracking-tight">
            Релиз {versionLabel}
          </h1>
          <Badge
            variant="outline"
            className={RELEASE_STATUS_BADGE_CLASS.PLANNED}
          >
            Черновик
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Черновик · план выпуска {formatReleaseDate(plannedDate)}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="gap-4 py-5">
            <CardHeader>
              <CardTitle className="text-base">Данные релиза</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="draft-release-version">
                    Версия <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="draft-release-version"
                    value={version}
                    disabled={!canEdit}
                    aria-invalid={Boolean(formErrors.version)}
                    onChange={(event) => {
                      setVersion(event.target.value);
                      if (formErrors.version) {
                        setFormErrors((prev) => ({
                          ...prev,
                          version: undefined,
                        }));
                      }
                    }}
                  />
                  {formErrors.version ? (
                    <p className="text-xs text-destructive">
                      {formErrors.version}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="draft-release-date">
                    Дата выпуска <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="draft-release-date"
                    type="date"
                    value={plannedDate}
                    disabled={!canEdit}
                    aria-invalid={Boolean(formErrors.plannedDate)}
                    onChange={(event) => {
                      setPlannedDate(event.target.value);
                      if (formErrors.plannedDate) {
                        setFormErrors((prev) => ({
                          ...prev,
                          plannedDate: undefined,
                        }));
                      }
                    }}
                  />
                  {formErrors.plannedDate ? (
                    <p className="text-xs text-destructive">
                      {formErrors.plannedDate}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="draft-release-description">Примечания</Label>
                <Textarea
                  id="draft-release-description"
                  rows={3}
                  value={description}
                  disabled={!canEdit}
                  placeholder="Краткое описание изменений релиза..."
                  onChange={(event) => setDescription(event.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="gap-4 py-5">
            <CardHeader>
              <CardTitle className="text-base">
                Состав релиза · {selectedBugIds.size} выбрано
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={bugSearch}
                  onChange={(event) => setBugSearch(event.target.value)}
                  placeholder="Найти баг по ID или заголовку"
                  className="pl-9"
                />
              </div>

              {projectBugsQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : filteredBugs.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  Подходящие баги не найдены.
                </p>
              ) : (
                <div className="space-y-6">
                  {confirmedBugs.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                        <span>Подтверждено</span>
                        <span className="text-muted-foreground">
                          {confirmedBugs.length}
                        </span>
                      </div>
                      <div className="divide-y">
                        {confirmedBugs.map((bug) => (
                          <ReleaseBugRow
                            key={bug.id}
                            projectId={projectId}
                            bug={bug}
                            checked
                            disabled={!canEdit}
                            rightLabel={`Закрыт · ${
                              bug.resolution
                                ? BUG_RESOLUTION_LABELS_RU[bug.resolution]
                                : 'Исправлено'
                            }`}
                            rightClassName="text-muted-foreground"
                            onToggle={() => bug.id && toggleBug(bug.id)}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {pendingBugs.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                        <span>Ожидают проверки</span>
                        <span className="text-muted-foreground">
                          {pendingBugs.length}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Включены с пометкой: выпуск не закроет и не верифицирует
                        эти баги.
                      </p>
                      <div className="divide-y">
                        {pendingBugs.map((bug) => {
                          const priority = bug.priority ?? 'MEDIUM';
                          const statusLabel = bug.status
                            ? BUG_STATUS_LABELS_RU[bug.status]
                            : 'Открыт';
                          return (
                            <ReleaseBugRow
                              key={bug.id}
                              projectId={projectId}
                              bug={bug}
                              checked
                              disabled={!canEdit}
                              priorityBadge={
                                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <span
                                    className={`h-2 w-2 rounded-full ${BUG_PRIORITY_DOT_CLASS[priority]}`}
                                  />
                                  {BUG_PRIORITY_LABELS_RU[priority]}
                                </span>
                              }
                              rightLabel={`${versionLabel} · ${statusLabel}`}
                              rightClassName="text-amber-700"
                              onToggle={() => bug.id && toggleBug(bug.id)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {closedNonFixedSelectedBugs.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                        <span>Закрыты без исправления</span>
                        <span className="text-muted-foreground">
                          {closedNonFixedSelectedBugs.length}
                        </span>
                      </div>
                      <div className="divide-y">
                        {closedNonFixedSelectedBugs.map((bug) => (
                          <ReleaseBugRow
                            key={bug.id}
                            projectId={projectId}
                            bug={bug}
                            checked
                            disabled={!canEdit}
                            rightLabel={`Закрыт · ${
                              bug.resolution
                                ? BUG_RESOLUTION_LABELS_RU[bug.resolution]
                                : 'Без исправления'
                            }`}
                            rightClassName="text-muted-foreground"
                            onToggle={() => bug.id && toggleBug(bug.id)}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {excludedBugs.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                        <span>Не включены в состав</span>
                        <span className="text-muted-foreground">
                          {excludedBugs.length}
                        </span>
                      </div>
                      <div className="divide-y">
                        {excludedBugs.map((bug) => {
                          const isRisk = isOpenRiskBug(bug);
                          const isClosedNonFixed = isClosedNonFixedBug(bug);
                          const statusLabel = bug.status
                            ? BUG_STATUS_LABELS_RU[bug.status]
                            : 'Открыт';
                          return (
                            <ReleaseBugRow
                              key={bug.id}
                              projectId={projectId}
                              bug={bug}
                              checked={false}
                              disabled={!canEdit}
                              rightLabel={
                                isClosedNonFixed
                                  ? 'Не является подтверждённым исправлением'
                                  : isRisk
                                    ? `${statusLabel} · риск для релиза`
                                    : statusLabel
                              }
                              rightClassName={
                                isRisk
                                  ? 'text-destructive'
                                  : 'text-muted-foreground'
                              }
                              onToggle={() => bug.id && toggleBug(bug.id)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="gap-4 py-5">
            <CardHeader>
              <CardTitle className="text-sm">Сводка состава</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">подтверждено</span>
                <span className="font-semibold text-foreground">
                  {totalConfirmedCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">ожидают проверки</span>
                <span className="font-semibold text-foreground">
                  {totalPendingCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">не включены</span>
                <span className="font-semibold text-foreground">
                  {Math.max(allBugs.length - selectedBugIds.size, 0)}
                </span>
              </div>

              {openRiskBugs.length > 0 ? (
                <Alert className="border-amber-200 bg-amber-50/70 text-amber-900 [&>svg]:text-amber-600">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs text-amber-900">
                    Есть незакрытые баги уровня «Критический» / «Высокий» —
                    потребуется подтверждение рисков.
                  </AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>

          <Card className="gap-4 py-5">
            <CardHeader>
              <CardTitle className="text-sm">Что произойдёт</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <div className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 font-semibold text-primary">
                  1
                </span>
                <span>Версия и состав станут неизменяемыми.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 font-semibold text-primary">
                  2
                </span>
                <span>Статусы багов не изменятся.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 font-semibold text-primary">
                  3
                </span>
                <span>Changelog сформируется автоматически.</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {canEdit ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
          <div className="flex items-center gap-4">
            <Button
              type="button"
              variant="ghost"
              className="px-0 text-destructive hover:bg-transparent hover:text-destructive/80"
              onClick={() => setDeleteOpen(true)}
              disabled={isMutating}
            >
              Удалить черновик
            </Button>
            <span className="text-xs text-muted-foreground">
              Версия и состав зафиксируются после выпуска.
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSaveDraft()}
              disabled={isMutating}
            >
              {updateRelease.isPending || setReleaseBugs.isPending
                ? 'Сохранение...'
                : 'Сохранить черновик'}
            </Button>
            <Button
              type="button"
              onClick={handleStartPublish}
              disabled={isMutating}
            >
              Выпустить релиз
            </Button>
          </div>
        </div>
      ) : null}

      <DeleteReleaseDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        projectId={projectId}
        release={{
          id: releaseId,
          version: version || release.version,
          bugsCount: selectedBugIds.size,
        }}
        onDeleted={() =>
          void navigate({
            to: '/projects/$projectId/releases',
            params: { projectId },
          })
        }
      />
    </div>
  );
}

interface ReleaseBugRowProps {
  projectId: string;
  bug: BugSummaryDto;
  checked: boolean;
  disabled: boolean;
  priorityBadge?: React.ReactNode;
  rightLabel: string;
  rightClassName: string;
  onToggle: () => void;
}

function ReleaseBugRow({
  projectId,
  bug,
  checked,
  disabled,
  priorityBadge,
  rightLabel,
  rightClassName,
  onToggle,
}: ReleaseBugRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Checkbox
          checked={checked}
          disabled={disabled}
          onCheckedChange={onToggle}
        />
        {bug.id ? (
          <Link
            to="/projects/$projectId/bugs/$bugId"
            params={{ projectId, bugId: bug.id }}
            className="shrink-0 font-semibold text-primary hover:underline"
          >
            {bug.key ?? '—'}
          </Link>
        ) : (
          <span className="shrink-0 font-semibold">{bug.key ?? '—'}</span>
        )}
        <span className="truncate text-foreground">
          {bug.title ?? 'Без названия'}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3 text-xs">
        {priorityBadge}
        <span className={rightClassName}>{rightLabel}</span>
      </div>
    </div>
  );
}
