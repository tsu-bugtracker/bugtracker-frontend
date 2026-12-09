import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { BugSummaryDto } from '@/api/generated/model';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { BUG_PRIORITY_DOT_CLASS } from '@/lib/bug-ui';
import { BUG_PRIORITY_LABELS_RU } from '@/lib/permissions';
import {
  formatReleaseDate,
  formatReleaseVersion,
  pluralizeRu,
} from '@/lib/release-ui';

interface RiskBugItem {
  bug: BugSummaryDto;
  included: boolean;
}

interface ReleasePublishFlowProps {
  mode: 'empty' | 'risks' | 'success';
  projectId: string;
  projectName: string;
  releaseVersion?: string | null;
  releaseDate?: string | null;
  totalCount: number;
  confirmedCount: number;
  pendingCount: number;
  riskBugs: RiskBugItem[];
  isSubmitting: boolean;
  onBackToDraft: () => void;
  onConfirmPublish: () => void;
  onOpenChangelog: () => void;
  onBackToList: () => void;
}

export function ReleasePublishFlow({
  mode,
  projectId,
  projectName,
  releaseVersion,
  releaseDate,
  totalCount,
  confirmedCount,
  pendingCount,
  riskBugs,
  isSubmitting,
  onBackToDraft,
  onConfirmPublish,
  onOpenChangelog,
  onBackToList,
}: ReleasePublishFlowProps) {
  const [emptyConfirmed, setEmptyConfirmed] = useState(false);
  const [risksConfirmed, setRisksConfirmed] = useState(false);

  const versionLabel = formatReleaseVersion(releaseVersion);
  const formattedDate = formatReleaseDate(releaseDate);

  if (mode === 'empty') {
    return (
      <div className="mx-auto max-w-4xl space-y-6 p-6">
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
        </nav>

        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Выпустить пустой релиз?
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Релиз {versionLabel} · состав: 0 багов
          </p>
        </div>

        <Card>
          <CardContent className="flex flex-col items-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <AlertCircle className="h-6 w-6" />
            </div>

            <p className="mt-5 text-base font-medium text-foreground">
              Релиз без изменений: выбрано 0 багов.
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              В changelog будет указано «Без изменений».
            </p>

            <div className="mt-6 flex items-center gap-2.5">
              <Checkbox
                id="confirm-empty-release"
                checked={emptyConfirmed}
                onCheckedChange={(checked) =>
                  setEmptyConfirmed(checked === true)
                }
              />
              <Label
                htmlFor="confirm-empty-release"
                className="cursor-pointer text-sm font-normal"
              >
                Подтверждаю выпуск с пустым составом
              </Label>
            </div>

            <div className="mt-7 flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={onBackToDraft}
                disabled={isSubmitting}
              >
                Изменить состав
              </Button>
              <Button
                type="button"
                onClick={onConfirmPublish}
                disabled={!emptyConfirmed || isSubmitting}
              >
                {isSubmitting ? 'Публикация...' : 'Выпустить пустой релиз'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (mode === 'risks') {
    const changesWord = pluralizeRu(
      totalCount,
      'изменение',
      'изменения',
      'изменений',
    );

    return (
      <div className="mx-auto max-w-4xl space-y-6 p-6">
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
        </nav>

        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Подтвердите риски выпуска
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Релиз {versionLabel} · {totalCount} {changesWord} · {confirmedCount}{' '}
            подтверждено · {pendingCount} ожидают проверки
          </p>
        </div>

        <Card>
          <CardContent className="flex flex-col items-center px-6 py-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <AlertCircle className="h-6 w-6" />
            </div>

            <p className="mt-5 max-w-md text-center text-base font-medium text-foreground">
              Есть незакрытые баги уровня «Критический» / «Высокий». Для
              выпуска подтвердите риск.
            </p>
            <p className="mt-1.5 text-center text-sm text-muted-foreground">
              Без подтверждения выпуск недоступен. Выпуск не закроет эти баги.
            </p>

            <div className="mt-6 w-full max-w-2xl divide-y rounded-lg border">
              {riskBugs.map(({ bug, included }) => {
                const priority = bug.priority ?? 'HIGH';
                return (
                  <div
                    key={bug.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="shrink-0 font-semibold text-foreground">
                        {bug.key ?? '—'}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
                        <span
                          className={`h-2 w-2 rounded-full ${BUG_PRIORITY_DOT_CLASS[priority]}`}
                        />
                        {BUG_PRIORITY_LABELS_RU[priority]}
                      </span>
                      {bug.title ? (
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">
                          {bug.title}
                        </span>
                      ) : null}
                    </div>
                    <span
                      className={
                        included
                          ? 'shrink-0 text-xs font-medium text-destructive'
                          : 'shrink-0 text-xs text-muted-foreground'
                      }
                    >
                      {included ? 'Включён' : 'Исключён'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex items-center gap-2.5">
              <Checkbox
                id="confirm-risk-release"
                checked={risksConfirmed}
                onCheckedChange={(checked) =>
                  setRisksConfirmed(checked === true)
                }
              />
              <Label
                htmlFor="confirm-risk-release"
                className="cursor-pointer text-sm font-normal"
              >
                Подтверждаю риск незакрытых критических и высоких багов
              </Label>
            </div>

            <div className="mt-7 flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={onBackToDraft}
                disabled={isSubmitting}
              >
                Изменить состав
              </Button>
              <Button
                type="button"
                onClick={onConfirmPublish}
                disabled={!risksConfirmed || isSubmitting}
              >
                {isSubmitting ? 'Публикация...' : 'Подтвердить и выпустить'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const bugsWord = pluralizeRu(totalCount, 'баг', 'бага', 'багов');

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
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
      </nav>

      <div>
        <h1 className="text-3xl font-bold tracking-tight">Релиз опубликован</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {versionLabel} · выпущен {formattedDate}
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-col items-center px-6 py-12">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>

          <p className="mt-5 text-center text-base text-foreground">
            Состав и версия зафиксированы. Статусы багов не изменились.
          </p>

          <div className="mt-6 w-full max-w-md divide-y text-sm">
            <div className="flex items-center justify-between py-2.5">
              <span className="text-muted-foreground">Статус</span>
              <Badge
                variant="outline"
                className="border-emerald-200 bg-emerald-50 text-emerald-700"
              >
                Выпущен
              </Badge>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-muted-foreground">Версия</span>
              <span className="font-medium text-foreground">
                {versionLabel}
              </span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-muted-foreground">Дата выпуска</span>
              <span className="font-medium text-foreground">
                {formattedDate}
              </span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-muted-foreground">Состав</span>
              <span className="font-medium text-foreground">
                {totalCount} {bugsWord}
              </span>
            </div>
          </div>

          <div className="mt-7 flex items-center gap-3">
            <Button type="button" onClick={onOpenChangelog}>
              Открыть changelog
            </Button>
            <Button type="button" variant="outline" onClick={onBackToList}>
              К списку релизов
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
