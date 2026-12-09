import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  getGetBugHistoryQueryKey,
  getGetBugQueryKey,
  getListCommentsQueryKey,
  getListProjectBugsQueryKey,
  useClarifyBug,
} from '@/api/generated/bugs/bugs';
import type { BugDetailsDto, CommentDto } from '@/api/generated/model';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { parseApiError } from '@/lib/api-error';
import { formatShortDateTime, formatShortName } from '@/lib/bug-ui';
import { ROLE_LABELS_RU } from '@/lib/permissions';

interface BugClarifyCardProps {
  bug: BugDetailsDto;
  projectId: string;
  latestQuestion?: CommentDto;
}

export function BugClarifyCard({
  bug,
  projectId,
  latestQuestion,
}: BugClarifyCardProps) {
  const queryClient = useQueryClient();
  const clarifyMutation = useClarifyBug();

  const [comment, setComment] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState(
    bug.stepsToReproduce ?? '',
  );
  const [environment, setEnvironment] = useState(bug.environment ?? '');
  const [showExtraFields, setShowExtraFields] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!bug.id || !comment.trim()) {
      toast.error('Введите ответ на запрос уточнения');
      return;
    }

    try {
      await clarifyMutation.mutateAsync({
        bugId: bug.id,
        data: {
          comment: comment.trim(),
          stepsToReproduce:
            stepsToReproduce.trim() !== (bug.stepsToReproduce ?? '').trim()
              ? stepsToReproduce.trim()
              : undefined,
          environment:
            environment.trim() !== (bug.environment ?? '').trim()
              ? environment.trim()
              : undefined,
        },
      });
      toast.success('Уточнения сохранены, баг возвращён в работу');
      setComment('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bug.id) }),
        queryClient.invalidateQueries({
          queryKey: getListCommentsQueryKey(bug.id),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetBugHistoryQueryKey(bug.id),
        }),
        queryClient.invalidateQueries({
          queryKey: getListProjectBugsQueryKey(projectId),
        }),
      ]);
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось отправить уточнения',
      );
    }
  };

  return (
    <Card id="bug-clarify-card" className="gap-4 py-5">
      <CardHeader>
        <CardTitle className="text-base">Уточнение по багу</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {latestQuestion && (
            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <p className="text-xs text-muted-foreground">
                {formatShortName(latestQuestion.author)} ·{' '}
                {ROLE_LABELS_RU.DEVELOPER} ·{' '}
                {formatShortDateTime(latestQuestion.createdAt)}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-foreground">
                {latestQuestion.text}
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="clarify-comment">Ответ *</Label>
            <Textarea
              id="clarify-comment"
              rows={3}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Опишите точные шаги, условия или стенд воспроизведения..."
              required
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowExtraFields((prev) => !prev)}
              className="text-xs font-medium text-primary hover:underline"
            >
              {showExtraFields
                ? 'Скрыть поля шагов и окружения'
                : 'Обновить шаги воспроизведения или окружение'}
            </button>
          </div>

          {showExtraFields && (
            <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
              <div className="space-y-2">
                <Label htmlFor="clarify-steps">Шаги воспроизведения</Label>
                <Textarea
                  id="clarify-steps"
                  rows={3}
                  value={stepsToReproduce}
                  onChange={(event) => setStepsToReproduce(event.target.value)}
                  placeholder="1. Открыть..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="clarify-env">Окружение</Label>
                <Input
                  id="clarify-env"
                  value={environment}
                  onChange={(event) => setEnvironment(event.target.value)}
                  placeholder="Сборка: build-47 · ОС: Windows 11 · Браузер: Chrome 121"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Баг вернётся в работу. Ответственный сохранится.
            </p>
            <Button
              type="submit"
              disabled={clarifyMutation.isPending || !comment.trim()}
            >
              {clarifyMutation.isPending
                ? 'Сохранение...'
                : 'Сохранить уточнения'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
