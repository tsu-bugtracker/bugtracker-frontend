import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  GitCommitHorizontal,
  Info,
  Paperclip,
  Plus,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetBugHistoryQueryKey,
  getGetBugQueryKey,
  getListAttachmentsQueryKey,
  getListCommentsQueryKey,
  getListProjectBugsQueryKey,
  useFixBug,
  useGetBug,
  useUploadAttachment,
} from '@/api/generated/bugs/bugs';
import { useListProjectGitCommits } from '@/api/generated/git-integration/git-integration';
import type { CommitReferenceInputDto } from '@/api/generated/model';
import {
  getGetMyTasksQueryKey,
  getGetProjectBacklogQueryKey,
} from '@/api/generated/planning/planning';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import { useGetProject } from '@/api/generated/projects/projects';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
  formatFileSize,
  formatShortDate,
  formatShortName,
  validateAttachmentFile,
} from '@/lib/bug-ui';
import { BUG_STATUS_LABELS_RU } from '@/lib/permissions';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/bugs/$bugId/fix',
)({
  component: BugFixPage,
});

function BugFixPage() {
  const { projectId, bugId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const projectQuery = useGetProject(projectId);
  const bugQuery = useGetBug(bugId);
  const profileQuery = useGetCurrentProfile();
  const gitCommitsQuery = useListProjectGitCommits(projectId, {
    page: 0,
    size: 50,
  });

  const fixBugMutation = useFixBug();
  const uploadAttachmentMutation = useUploadAttachment();

  const [commits, setCommits] = useState<CommitReferenceInputDto[]>([]);
  const [commitHashInput, setCommitHashInput] = useState('');
  const [mrUrlInput, setMrUrlInput] = useState('');
  const [comment, setComment] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const project = projectQuery.data;
  const bug = bugQuery.data;
  const role = project?.myRole;
  const isArchived = project?.status === 'ARCHIVED';
  const currentUserId = profileQuery.data?.id;

  const handleAddCommitRef = () => {
    const hash = commitHashInput.trim();
    const mrUrl = mrUrlInput.trim();
    if (!hash && !mrUrl) {
      toast.error('Укажите хэш коммита или ссылку на MR');
      return;
    }
    setCommits((prev) => [
      ...prev,
      {
        commitHash: hash || undefined,
        mergeRequestUrl: mrUrl || undefined,
      },
    ]);
    setCommitHashInput('');
    setMrUrlInput('');
  };

  const handlePickGitCommit = (hash: string) => {
    if (!hash) return;
    if (commits.some((item) => item.commitHash === hash)) {
      toast.info('Этот коммит уже добавлен');
      return;
    }
    setCommits((prev) => [...prev, { commitHash: hash }]);
  };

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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError(null);

    const pendingCommits = [...commits];
    if (commitHashInput.trim() || mrUrlInput.trim()) {
      pendingCommits.push({
        commitHash: commitHashInput.trim() || undefined,
        mergeRequestUrl: mrUrlInput.trim() || undefined,
      });
    }

    setSubmitting(true);
    try {
      await fixBugMutation.mutateAsync({
        bugId,
        data: {
          commits: pendingCommits.length > 0 ? pendingCommits : undefined,
          comment: comment.trim() || undefined,
        },
      });

      for (const file of files) {
        await uploadAttachmentMutation.mutateAsync({
          bugId,
          data: { file },
        });
      }

      toast.success('Баг передан на проверку');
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
      void navigate({
        to: '/projects/$projectId/bugs/$bugId',
        params: { projectId, bugId },
      });
    } catch (error) {
      const message =
        parseApiError(error).message || 'Не удалось передать баг на проверку';
      setSubmitError(message);
      toast.error(message);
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

  const canFix =
    !isArchived &&
    role === 'DEVELOPER' &&
    (bug.status === 'IN_PROGRESS' || bug.status === 'RETURNED') &&
    (!bug.assignee?.id || bug.assignee.id === currentUserId);

  const syncedCommits = gitCommitsQuery.data?.items ?? [];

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
            <span className="text-foreground">Передача на проверку</span>
          </nav>

          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Передать на проверку
            </h1>
            <p className="text-sm text-muted-foreground">
              {bug.key} · {bug.title}
            </p>
          </div>
        </div>

        {!canFix ? (
          <Alert className="items-center [&>svg]:translate-y-0">
            <Info className="size-4" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                Передача на проверку недоступна: требуются роль разработчика,
                назначение на вас и статус «В работе» или «Возвращён».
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
            <form onSubmit={handleSubmit} className="space-y-4">
              {submitError && (
                <Alert variant="destructive">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              )}

              <Card className="gap-4 py-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    Ссылки на коммиты и MR
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {syncedCommits.length > 0 ? (
                    <div className="space-y-2">
                      <Label>Выбрать из синхронизированных коммитов</Label>
                      <Select onValueChange={handlePickGitCommit}>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Выберите коммит из репозитория" />
                        </SelectTrigger>
                        <SelectContent>
                          {syncedCommits.map((item) =>
                            item.commitHash ? (
                              <SelectItem
                                key={item.commitHash}
                                value={item.commitHash}
                              >
                                {item.commitHash.slice(0, 7)} ·{' '}
                                {item.title ?? 'Без описания'}
                              </SelectItem>
                            ) : null,
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Синхронизированные коммиты не найдены. Вы можете указать
                      хэш коммита или ссылку на MR вручную, либо передать без
                      ссылок.
                    </p>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="fix-mr-url">Ссылка на MR</Label>
                      <Input
                        id="fix-mr-url"
                        value={mrUrlInput}
                        onChange={(event) => setMrUrlInput(event.target.value)}
                        placeholder="https://github.com/org/repo/pull/42"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="fix-commit-hash">Хэш коммита</Label>
                      <Input
                        id="fix-commit-hash"
                        value={commitHashInput}
                        onChange={(event) =>
                          setCommitHashInput(event.target.value)
                        }
                        placeholder="06e33f10..."
                      />
                    </div>
                  </div>

                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddCommitRef}
                    >
                      <Plus className="size-3.5" />
                      Добавить ссылку
                    </Button>
                  </div>

                  {commits.length > 0 && (
                    <ul className="space-y-2">
                      {commits.map((item, index) => (
                        <li
                          key={`${item.commitHash ?? ''}-${item.mergeRequestUrl ?? ''}-${index}`}
                          className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <GitCommitHorizontal className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate">
                              {item.mergeRequestUrl ?? item.commitHash}
                              {item.mergeRequestUrl && item.commitHash
                                ? ` (${item.commitHash.slice(0, 7)})`
                                : ''}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setCommits((prev) =>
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
                </CardContent>
              </Card>

              <Card className="gap-4 py-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    Выполненная работа и доказательства
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="fix-comment">Что сделано</Label>
                    <Textarea
                      id="fix-comment"
                      rows={4}
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                      placeholder="Опишите внесённые изменения и что нужно проверить..."
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>Доказательства исправления (опционально)</Label>
                      <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline">
                        <Paperclip className="size-3.5" />
                        Прикрепить файлы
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

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  После передачи статус изменится на «На проверке».
                </p>
                <div className="flex items-center gap-2">
                  <Button asChild type="button" variant="outline">
                    <Link
                      to="/projects/$projectId/bugs/$bugId"
                      params={{ projectId, bugId }}
                    >
                      Отмена
                    </Link>
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Передача...' : 'Передать на проверку'}
                  </Button>
                </div>
              </div>
            </form>

            <div className="space-y-4">
              <Card className="gap-4 py-5">
                <CardHeader>
                  <CardTitle className="text-base">Сводка бага</CardTitle>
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
                    <span className="text-muted-foreground">Ответственный</span>
                    <span className="font-medium">
                      {formatShortName(bug.assignee)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Дедлайн</span>
                    <span className="font-medium">
                      {bug.deadline ? formatShortDate(bug.deadline) : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">План-релиз</span>
                    <span className="font-medium">
                      {bug.targetRelease?.version ?? '—'}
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
                    <li>Статус изменится на «На проверке».</li>
                    <li>Тимлид и тестировщик получат уведомление.</li>
                    <li>Материалы появятся в истории и карточке бага.</li>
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
