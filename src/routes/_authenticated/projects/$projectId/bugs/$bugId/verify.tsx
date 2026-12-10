import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  ExternalLink,
  Info,
  Paperclip,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetBugHistoryQueryKey,
  getGetBugQueryKey,
  getListAttachmentsQueryKey,
  getListCommentsQueryKey,
  getListProjectBugsQueryKey,
  useCloseWithoutFix,
  useGetBug,
  useLinkBugs,
  useListAttachments,
  useListComments,
  useListProjectBugs,
  useUploadAttachment,
  useVerifyBug,
} from '@/api/generated/bugs/bugs';
import {
  CloseWithoutFixRequestResolution,
  VerifyBugRequestDecision,
} from '@/api/generated/model';
import {
  getGetMyTasksQueryKey,
  getGetProjectBacklogQueryKey,
} from '@/api/generated/planning/planning';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import { useGetProject } from '@/api/generated/projects/projects';
import { useListProjectReleases } from '@/api/generated/releases/releases';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { parseApiError } from '@/lib/api-error';
import {
  BUG_STATUS_BADGE_CLASS,
  downloadAttachmentBlob,
  formatFileSize,
  formatShortDate,
  formatShortName,
  parseMergeRequestLabel,
  validateAttachmentFile,
} from '@/lib/bug-ui';
import { BUG_STATUS_LABELS_RU } from '@/lib/permissions';
import { cn } from '@/lib/utils';

type VerifyMode = 'confirm' | 'return' | 'close';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/bugs/$bugId/verify',
)({
  validateSearch: (search: Record<string, unknown>): { mode?: VerifyMode } => {
    if (
      search.mode === 'confirm' ||
      search.mode === 'return' ||
      search.mode === 'close'
    ) {
      return { mode: search.mode };
    }
    return {};
  },
  component: BugVerifyPage,
});

const closeResolutions = [
  {
    value: CloseWithoutFixRequestResolution.NOT_A_BUG,
    label: 'Не дефект',
  },
  {
    value: CloseWithoutFixRequestResolution.DUPLICATE,
    label: 'Дубликат',
  },
  {
    value: CloseWithoutFixRequestResolution.CANNOT_REPRODUCE,
    label: 'Не воспроизводится',
  },
] as const;

function BugVerifyPage() {
  const { projectId, bugId } = Route.useParams();
  const { mode: searchMode } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const projectQuery = useGetProject(projectId);
  const bugQuery = useGetBug(bugId);
  const profileQuery = useGetCurrentProfile();
  const attachmentsQuery = useListAttachments(bugId);
  const commentsQuery = useListComments(bugId, { page: 0, size: 50 });
  const releasesQuery = useListProjectReleases(projectId);
  const projectBugsQuery = useListProjectBugs(projectId, { size: 100 });

  const verifyBugMutation = useVerifyBug();
  const closeWithoutFixMutation = useCloseWithoutFix();
  const linkBugsMutation = useLinkBugs();
  const uploadAttachmentMutation = useUploadAttachment();

  const project = projectQuery.data;
  const bug = bugQuery.data;
  const role = project?.myRole;
  const isArchived = project?.status === 'ARCHIVED';
  const currentUserId = profileQuery.data?.id;
  const isInReview = bug?.status === 'IN_REVIEW';

  const [mode, setMode] = useState<VerifyMode>(searchMode ?? 'confirm');
  const [fixedInReleaseId, setFixedInReleaseId] = useState<string>('none');
  const [comment, setComment] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [resolution, setResolution] =
    useState<CloseWithoutFixRequestResolution>(
      CloseWithoutFixRequestResolution.NOT_A_BUG,
    );
  const [duplicateOfBugId, setDuplicateOfBugId] = useState<string>('none');
  const [fieldErrors, setFieldErrors] = useState<{
    comment?: string;
    duplicateOfBugId?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!bug) return;
    if (bug.status !== 'IN_REVIEW') {
      setMode('close');
    } else if (searchMode) {
      setMode(searchMode);
    }
    if (bug.targetRelease?.id) {
      setFixedInReleaseId(bug.targetRelease.id);
    }
  }, [bug, searchMode]);

  const handleSelectFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    for (const file of picked) {
      const error = validateAttachmentFile(file);
      if (error) {
        toast.error(`${file.name}: ${error}`);
        return;
      }
    }
    setFiles((prev) => [...prev, ...picked]);
  };

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bugId) }),
      queryClient.invalidateQueries({
        queryKey: getGetBugHistoryQueryKey(bugId),
      }),
      queryClient.invalidateQueries({
        queryKey: getListCommentsQueryKey(bugId),
      }),
      queryClient.invalidateQueries({
        queryKey: getListAttachmentsQueryKey(bugId),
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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: { comment?: string; duplicateOfBugId?: string } = {};

    if (mode === 'return' && !comment.trim()) {
      nextErrors.comment =
        'Укажите комментарий и окружение проверки для возврата';
    }
    if (mode === 'close' && !comment.trim()) {
      nextErrors.comment = 'Укажите обоснование закрытия бага';
    }
    if (
      mode === 'close' &&
      resolution === CloseWithoutFixRequestResolution.DUPLICATE &&
      duplicateOfBugId === 'none'
    ) {
      nextErrors.duplicateOfBugId = 'Выберите канонический баг-оригинал';
    }

    if (nextErrors.comment || nextErrors.duplicateOfBugId) {
      setFieldErrors(nextErrors);
      toast.error(
        nextErrors.comment ??
          nextErrors.duplicateOfBugId ??
          'Проверьте заполнение формы',
      );
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      if (mode === 'confirm') {
        await verifyBugMutation.mutateAsync({
          bugId,
          data: {
            decision: VerifyBugRequestDecision.CONFIRM,
            fixedInReleaseId:
              fixedInReleaseId !== 'none' ? fixedInReleaseId : undefined,
            comment: comment.trim() || undefined,
          },
        });
        for (const file of files) {
          await uploadAttachmentMutation.mutateAsync({
            bugId,
            data: { file },
          });
        }
        toast.success('Исправление подтверждено, баг закрыт');
      } else if (mode === 'return') {
        await verifyBugMutation.mutateAsync({
          bugId,
          data: {
            decision: VerifyBugRequestDecision.RETURN,
            comment: comment.trim(),
          },
        });
        for (const file of files) {
          await uploadAttachmentMutation.mutateAsync({
            bugId,
            data: { file },
          });
        }
        toast.success('Баг возвращён на доработку');
      } else {
        const canonicalId =
          resolution === CloseWithoutFixRequestResolution.DUPLICATE &&
          duplicateOfBugId !== 'none'
            ? duplicateOfBugId
            : undefined;
        await closeWithoutFixMutation.mutateAsync({
          bugId,
          data: {
            resolution,
            duplicateOfBugId: canonicalId,
            comment: comment.trim(),
          },
        });
        if (canonicalId) {
          try {
            await linkBugsMutation.mutateAsync({
              bugId,
              data: {
                targetBugId: canonicalId,
                linkType: 'DUPLICATES',
              },
            });
          } catch {
            // Link may already exist; ignore duplicate-link errors
          }
        }
        toast.success('Баг закрыт без исправления');
      }

      await invalidateAll();
      void navigate({
        to: '/projects/$projectId/bugs/$bugId',
        params: { projectId, bugId },
      });
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось выполнить действие',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (bugQuery.isPending || projectQuery.isPending) {
    return (
      <div className="p-6">
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Skeleton className="h-96 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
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

  const isClosed = bug.status === 'CLOSED';
  const isOwnFix = Boolean(currentUserId) && bug.assignee?.id === currentUserId;
  const canAccess = !isArchived && role === 'TESTER' && !isClosed;
  const bugAttachments = (attachmentsQuery.data ?? []).filter(
    (item) => !item.commentId,
  );
  const comments = [...(commentsQuery.data?.items ?? [])].sort((a, b) => {
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tB - tA;
  });
  const latestComment =
    comments.find(
      (item) =>
        Boolean(item.text?.trim()) &&
        (!bug.assignee?.id || item.author?.id === bug.assignee.id),
    ) ?? comments.find((item) => Boolean(item.text?.trim()));
  const candidateDuplicates = (projectBugsQuery.data?.items ?? []).filter(
    (item) => item.id && item.id !== bugId,
  );

  const pageTitle =
    mode === 'return'
      ? 'Вернуть на доработку'
      : mode === 'close'
        ? 'Закрыть без исправления'
        : 'Проверка исправления';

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
              {project?.name ?? 'Проект'}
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
            <Link
              to="/projects/$projectId/bugs/$bugId"
              params={{ projectId, bugId }}
              className="hover:text-foreground"
            >
              {bug.key ?? bugId}
            </Link>
            <span>/</span>
            <span className="text-foreground">
              {mode === 'close' ? 'Закрытие бага' : 'Проверка'}
            </span>
          </nav>

          <div>
            <h1 className="text-2xl font-bold tracking-tight">{pageTitle}</h1>
            <p className="text-sm text-muted-foreground">
              {bug.key} · {bug.title}
            </p>
          </div>
        </div>

        {!canAccess ? (
          <Alert className="items-center [&>svg]:translate-y-0">
            <Info className="size-4" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {isClosed
                  ? 'Баг уже закрыт.'
                  : isArchived
                    ? 'Проект в архиве — проверка недоступна.'
                    : 'Проверка и закрытие бага доступны только тестировщику.'}
              </span>
              <Button asChild variant="outline" size="sm">
                <Link
                  to="/projects/$projectId/bugs/$bugId"
                  params={{ projectId, bugId }}
                >
                  Вернуться к багу
                </Link>
              </Button>
            </AlertDescription>
          </Alert>
        ) : isOwnFix && mode !== 'close' ? (
          <Alert
            variant="destructive"
            className="items-center [&>svg]:translate-y-0"
          >
            <AlertTriangle className="size-4" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                Нельзя проверить собственный фикс: вы указаны ответственным за
                этот баг.
              </span>
              <Button asChild variant="outline" size="sm">
                <Link
                  to="/projects/$projectId/bugs/$bugId"
                  params={{ projectId, bugId }}
                >
                  Вернуться к багу
                </Link>
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {isInReview && mode !== 'close' && (
                <Card className="gap-4 py-5">
                  <CardHeader>
                    <CardTitle className="text-base">
                      Материалы исправления
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
                      <span>
                        Исправил:{' '}
                        <strong className="font-medium text-foreground">
                          {formatShortName(bug.assignee)}
                        </strong>
                      </span>
                      <span>
                        Проверяет:{' '}
                        <strong className="font-medium text-foreground">
                          {formatShortName(profileQuery.data)}
                        </strong>
                      </span>
                    </div>

                    {latestComment?.text && (
                      <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                        <p className="text-xs text-muted-foreground">
                          Что сделано / комментарий разработчика
                          {latestComment.author
                            ? ` · ${formatShortName(latestComment.author)}`
                            : ''}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">
                          {latestComment.text}
                        </p>
                      </div>
                    )}

                    {(bug.commits ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {(bug.commits ?? []).map((commit) => (
                          <a
                            key={commit.id ?? commit.commitHash}
                            href={commit.mergeRequestUrl ?? '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            {commit.mergeRequestUrl
                              ? parseMergeRequestLabel(commit.mergeRequestUrl)
                              : commit.commitHash?.slice(0, 7)}
                            <ExternalLink className="size-3" />
                          </a>
                        ))}
                      </div>
                    )}

                    {bugAttachments.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {bugAttachments.map((file) => (
                          <Button
                            key={file.id}
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              file.id &&
                              void downloadAttachmentBlob(
                                file.id,
                                file.fileName ?? 'attachment',
                              )
                            }
                          >
                            <Download className="size-3.5" />
                            {file.fileName}
                          </Button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {isInReview && (
                <Card className="gap-4 py-5">
                  <CardHeader>
                    <CardTitle className="text-base">
                      Результат проверки
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {[
                      {
                        id: 'confirm' as const,
                        title: 'Исправление работает',
                        desc: 'Баг закроется с резолюцией «Исправлено».',
                      },
                      {
                        id: 'return' as const,
                        title: 'Дефект повторяется',
                        desc: 'Вернёте баг разработчику с комментарием.',
                      },
                      {
                        id: 'close' as const,
                        title: 'Закрыть без исправления',
                        desc: 'Дубликат, не дефект или не воспроизводится.',
                      },
                    ].map((option) => (
                      <label
                        key={option.id}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 text-sm transition-colors',
                          mode === option.id
                            ? 'border-primary bg-primary/5'
                            : 'hover:bg-muted/40',
                        )}
                      >
                        <input
                          type="radio"
                          name="verify-mode"
                          checked={mode === option.id}
                          onChange={() => setMode(option.id)}
                          className="mt-1"
                        />
                        <span>
                          <span className="block font-medium">
                            {option.title}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {option.desc}
                          </span>
                        </span>
                      </label>
                    ))}
                  </CardContent>
                </Card>
              )}

              {mode === 'confirm' && isInReview && (
                <Card className="gap-4 py-5">
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Версия / релиз, где исправлено</Label>
                      <Select
                        value={fixedInReleaseId}
                        onValueChange={setFixedInReleaseId}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Не указан" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Не указан</SelectItem>
                          {(releasesQuery.data?.items ?? []).map((release) =>
                            release.id ? (
                              <SelectItem key={release.id} value={release.id}>
                                {release.version}
                              </SelectItem>
                            ) : null,
                          )}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="confirm-comment">
                        Комментарий проверки
                      </Label>
                      <Textarea
                        id="confirm-comment"
                        rows={3}
                        value={comment}
                        onChange={(event) => setComment(event.target.value)}
                        placeholder="Опишите результаты проверки..."
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>Доказательства проверки (опционально)</Label>
                        <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline">
                          <Paperclip className="size-3.5" />
                          Прикрепить
                          <input
                            type="file"
                            multiple
                            className="hidden"
                            onChange={handleSelectFiles}
                          />
                        </label>
                      </div>
                      {files.length > 0 && (
                        <ul className="space-y-1.5 rounded-lg border bg-muted/20 p-2.5 text-xs">
                          {files.map((file, index) => (
                            <li
                              key={`${file.name}-${index}`}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="truncate">
                                {file.name} · {formatFileSize(file.size)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setFiles((prev) =>
                                    prev.filter((_, i) => i !== index),
                                  )
                                }
                                className="text-muted-foreground hover:text-foreground"
                              >
                                <X className="size-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {mode === 'return' && isInReview && (
                <Card className="gap-4 py-5">
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="return-comment">
                        Комментарий и окружение проверки *
                      </Label>
                      <Textarea
                        id="return-comment"
                        rows={4}
                        value={comment}
                        onChange={(event) => {
                          setComment(event.target.value);
                          if (fieldErrors.comment) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              comment: undefined,
                            }));
                          }
                        }}
                        placeholder="Укажите шаги, на которых дефект повторяется, сборку и браузер/ОС..."
                      />
                      {fieldErrors.comment && (
                        <p className="text-xs text-destructive">
                          {fieldErrors.comment}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>Доказательства возврата (опционально)</Label>
                        <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline">
                          <Paperclip className="size-3.5" />
                          Прикрепить
                          <input
                            type="file"
                            multiple
                            className="hidden"
                            onChange={handleSelectFiles}
                          />
                        </label>
                      </div>
                      {files.length > 0 && (
                        <ul className="space-y-1.5 rounded-lg border bg-muted/20 p-2.5 text-xs">
                          {files.map((file, index) => (
                            <li
                              key={`${file.name}-${index}`}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="truncate">
                                {file.name} · {formatFileSize(file.size)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setFiles((prev) =>
                                    prev.filter((_, i) => i !== index),
                                  )
                                }
                                className="text-muted-foreground hover:text-foreground"
                              >
                                <X className="size-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <Alert className="border-amber-200 bg-amber-50 text-amber-900">
                      <AlertTriangle className="size-4 text-amber-600" />
                      <AlertDescription className="text-xs text-amber-900">
                        Статус станет «Возвращён».{' '}
                        {bug.assignee
                          ? `${formatShortName(bug.assignee)} останется ответственным.`
                          : ''}
                        {bug.deadline
                          ? ` Дедлайн: ${formatShortDate(bug.deadline)}.`
                          : ''}
                      </AlertDescription>
                    </Alert>
                  </CardContent>
                </Card>
              )}

              {mode === 'close' && (
                <Card className="gap-4 py-5">
                  <CardHeader>
                    <CardTitle className="text-base">Разбор дефекта</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Резолюция *</Label>
                      <Select
                        value={resolution}
                        onValueChange={(value) =>
                          setResolution(
                            value as CloseWithoutFixRequestResolution,
                          )
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {closeResolutions.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="close-comment">Обоснование *</Label>
                      <Textarea
                        id="close-comment"
                        rows={3}
                        value={comment}
                        onChange={(event) => {
                          setComment(event.target.value);
                          if (fieldErrors.comment) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              comment: undefined,
                            }));
                          }
                        }}
                        placeholder="Опишите причину закрытия без исправления..."
                      />
                      {fieldErrors.comment && (
                        <p className="text-xs text-destructive">
                          {fieldErrors.comment}
                        </p>
                      )}
                    </div>

                    {resolution ===
                      CloseWithoutFixRequestResolution.DUPLICATE && (
                      <div className="space-y-2">
                        <Label>Канонический баг *</Label>
                        <Select
                          value={duplicateOfBugId}
                          onValueChange={(value) => {
                            setDuplicateOfBugId(value);
                            if (fieldErrors.duplicateOfBugId) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                duplicateOfBugId: undefined,
                              }));
                            }
                          }}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Выберите баг-оригинал" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Не выбран</SelectItem>
                            {candidateDuplicates.map((item) =>
                              item.id ? (
                                <SelectItem key={item.id} value={item.id}>
                                  {item.key} · {item.title}
                                </SelectItem>
                              ) : null,
                            )}
                          </SelectContent>
                        </Select>
                        {fieldErrors.duplicateOfBugId && (
                          <p className="text-xs text-destructive">
                            {fieldErrors.duplicateOfBugId}
                          </p>
                        )}
                        {duplicateOfBugId !== 'none' && (
                          <div>
                            <Link
                              to="/projects/$projectId/bugs/$bugId"
                              params={{ projectId, bugId: duplicateOfBugId }}
                              className="text-xs font-medium text-primary hover:underline"
                            >
                              Открыть оригинал
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button asChild type="button" variant="outline">
                  <Link
                    to="/projects/$projectId/bugs/$bugId"
                    params={{ projectId, bugId }}
                  >
                    Отмена
                  </Link>
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? 'Сохранение...'
                    : mode === 'confirm'
                      ? 'Подтвердить исправление'
                      : mode === 'return'
                        ? 'Вернуть на доработку'
                        : 'Закрыть баг'}
                </Button>
              </div>
            </form>

            <div className="space-y-4">
              <Card className="gap-4 py-5">
                <CardHeader>
                  <CardTitle className="text-base">Сводка проверки</CardTitle>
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
                    <span className="text-muted-foreground">Автор фикса</span>
                    <span className="font-medium">
                      {bug.assignee
                        ? formatShortName(bug.assignee)
                        : 'Не назначен'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Проверяет</span>
                    <span className="font-medium">
                      {formatShortName(profileQuery.data)}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="gap-4 py-5">
                <CardHeader>
                  <CardTitle className="text-base">Что произойдёт</CardTitle>
                </CardHeader>
                <CardContent>
                  <ol className="list-decimal space-y-1.5 pl-4 text-xs text-muted-foreground">
                    {mode === 'confirm' ? (
                      <>
                        <li>Баг закроется с резолюцией «Исправлено».</li>
                        <li>Выбранный релиз сохранится в карточке.</li>
                        <li>Разработчик и тимлид получат уведомление.</li>
                      </>
                    ) : mode === 'return' ? (
                      <>
                        <li>Комментарий и доказательства сохранятся.</li>
                        <li>Статус изменится на «Возвращён».</li>
                        <li>Разработчик получит уведомление.</li>
                      </>
                    ) : (
                      <>
                        <li>Баг закроется без исправления.</li>
                        <li>Выбранная резолюция сохранится в истории.</li>
                        <li>Участники получат уведомление.</li>
                      </>
                    )}
                  </ol>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
