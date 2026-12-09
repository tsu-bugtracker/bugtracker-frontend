import { Link } from '@tanstack/react-router';
import { CheckCircle2 } from 'lucide-react';
import type { BugDetailsDto } from '@/api/generated/model';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  BUG_PRIORITY_DOT_CLASS,
  BUG_STATUS_BADGE_CLASS,
  formatDateTime,
  formatShortName,
} from '@/lib/bug-ui';
import {
  BUG_PRIORITY_LABELS_RU,
  BUG_STATUS_LABELS_RU,
} from '@/lib/permissions';
import { cn } from '@/lib/utils';

interface BugCreatedSuccessProps {
  projectId: string;
  projectName: string;
  bug: BugDetailsDto;
  onCreateAnother: () => void;
}

export function BugCreatedSuccess({
  projectId,
  projectName,
  bug,
  onCreateAnother,
}: BugCreatedSuccessProps) {
  const bugKey = bug.key ?? 'Новый баг';
  const status = bug.status ?? 'NEW';
  const priority = bug.priority ?? bug.recommendedPriority ?? 'MEDIUM';

  return (
    <div className="p-6">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <header>
          <nav
            aria-label="Хлебные крошки"
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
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
            <span>{bugKey}</span>
          </nav>

          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {bugKey} создан
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {projectName} · {formatDateTime(bug.createdAt)}
          </p>
        </header>

        <Card>
          <CardContent className="flex flex-col items-center px-6 py-10">
            <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-6" />
            </div>

            <p className="text-center text-sm text-muted-foreground">
              Тимлид и подписчики уведомлены. Карточка бага доступна в бэклоге.
            </p>

            <dl className="mt-6 w-full max-w-lg divide-y border-b text-sm">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-muted-foreground">Статус</dt>
                <dd>
                  <Badge
                    variant="outline"
                    className={BUG_STATUS_BADGE_CLASS[status]}
                  >
                    {BUG_STATUS_LABELS_RU[status]}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-muted-foreground">Приоритет</dt>
                <dd className="flex items-center gap-2 font-medium">
                  <span
                    className={cn(
                      'size-2 rounded-full',
                      BUG_PRIORITY_DOT_CLASS[priority],
                    )}
                  />
                  {BUG_PRIORITY_LABELS_RU[priority]}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-muted-foreground">Компонент</dt>
                <dd className="font-medium">
                  {bug.component?.name ?? 'Не указан'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-muted-foreground">Автор</dt>
                <dd className="font-medium">{formatShortName(bug.author)}</dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {bug.id && (
                <Button asChild>
                  <Link
                    to="/projects/$projectId/bugs/$bugId"
                    params={{ projectId, bugId: bug.id }}
                  >
                    Открыть карточку бага
                  </Link>
                </Button>
              )}
              <Button type="button" variant="outline" onClick={onCreateAnother}>
                Создать ещё
              </Button>
            </div>

            <Link
              to="/projects/$projectId/bugs"
              params={{ projectId }}
              className="mt-4 text-xs font-medium text-primary hover:underline"
            >
              Вернуться к списку багов
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
