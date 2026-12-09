import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { AlertTriangle, Paperclip, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetBugHistoryQueryKey,
  getGetBugQueryKey,
  getListAttachmentsQueryKey,
  getListCommentsQueryKey,
  getListProjectBugsQueryKey,
  useReopenBug,
  useUploadAttachment,
} from '@/api/generated/bugs/bugs';
import type { BugDetailsDto } from '@/api/generated/model';
import { useListProjectReleases } from '@/api/generated/releases/releases';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
  formatFileSize,
  getDaysSince,
  validateAttachmentFile,
} from '@/lib/bug-ui';

interface BugReopenCardProps {
  bug: BugDetailsDto;
  projectId: string;
  onCancel: () => void;
  onSuccess: () => void;
}

export function BugReopenCard({
  bug,
  projectId,
  onCancel,
  onSuccess,
}: BugReopenCardProps) {
  const queryClient = useQueryClient();
  const reopenMutation = useReopenBug();
  const uploadAttachmentMutation = useUploadAttachment();
  const releasesQuery = useListProjectReleases(projectId);

  const [comment, setComment] = useState('');
  const [releaseId, setReleaseId] = useState<string>('none');
  const [files, setFiles] = useState<File[]>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const daysSinceUpdate = getDaysSince(bug.updatedAt);
  const isOver30Days = daysSinceUpdate !== null && daysSinceUpdate > 30;
  const isReleasedFix = bug.fixedInRelease?.status === 'RELEASED';
  const isDuplicate = bug.resolution === 'DUPLICATE';
  const hasWarning = isOver30Days || isReleasedFix || isDuplicate;

  let warningText = '';
  if (isDuplicate) {
    warningText =
      'Баг закрыт как дубликат. Рекомендуется вести дальнейшую работу в каноническом баге.';
  } else if (isOver30Days) {
    warningText =
      'Баг закрыт более 30 дней назад. Рекомендуем создать новый баг со связью со старым.';
  } else if (isReleasedFix && bug.fixedInRelease?.version) {
    warningText = `Релиз ${bug.fixedInRelease.version} уже выпущен. Рекомендуется создать новый связанный баг.`;
  }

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
    if (!bug.id || !comment.trim()) {
      toast.error('Укажите причину переоткрытия');
      return;
    }
    if (hasWarning && !acknowledged) {
      toast.error('Подтвердите, что ознакомились с предупреждением');
      return;
    }

    setSubmitting(true);
    try {
      await reopenMutation.mutateAsync({
        bugId: bug.id,
        data: {
          comment: comment.trim(),
          releaseId: releaseId !== 'none' ? releaseId : undefined,
        },
      });

      for (const file of files) {
        await uploadAttachmentMutation.mutateAsync({
          bugId: bug.id,
          data: { file },
        });
      }

      toast.success('Баг переоткрыт');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bug.id) }),
        queryClient.invalidateQueries({
          queryKey: getListCommentsQueryKey(bug.id),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetBugHistoryQueryKey(bug.id),
        }),
        queryClient.invalidateQueries({
          queryKey: getListAttachmentsQueryKey(bug.id),
        }),
        queryClient.invalidateQueries({
          queryKey: getListProjectBugsQueryKey(projectId),
        }),
      ]);
      onSuccess();
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось переоткрыть баг',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="gap-4 py-5">
      <CardHeader>
        <CardTitle className="text-base">Переоткрыть дефект</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {hasWarning && (
            <div className="space-y-2.5">
              <Alert className="border-amber-200 bg-amber-50 text-amber-900">
                <AlertTriangle className="size-4 text-amber-600" />
                <AlertDescription className="text-amber-900">
                  {warningText}
                </AlertDescription>
              </Alert>
              <div>
                <Button asChild type="button" variant="outline" size="sm">
                  <Link
                    to="/projects/$projectId/bugs/new"
                    params={{ projectId }}
                  >
                    Создать связанный баг
                  </Link>
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="reopen-comment">Причина *</Label>
            <Textarea
              id="reopen-comment"
              rows={3}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Опишите, почему дефект необходимо переоткрыть..."
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Релиз воспроизведения (опционально)</Label>
            <Select value={releaseId} onValueChange={setReleaseId}>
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
            <div className="flex items-center justify-between">
              <Label>Доказательства (опционально)</Label>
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
                        setFiles((prev) => prev.filter((_, i) => i !== index))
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

          {hasWarning && (
            <label className="flex items-center gap-2 text-xs text-foreground">
              <Checkbox
                checked={acknowledged}
                onCheckedChange={(checked) => setAcknowledged(checked === true)}
              />
              <span>Предупреждение прочитано; выбираю переоткрытие</span>
            </label>
          )}

          <p className="text-xs text-muted-foreground">
            Статус станет «Переоткрыт», резолюция очистится.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              disabled={
                submitting ||
                !comment.trim() ||
                (hasWarning && !acknowledged)
              }
            >
              {submitting ? 'Переоткрытие...' : 'Переоткрыть'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={submitting}
            >
              Отмена
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
