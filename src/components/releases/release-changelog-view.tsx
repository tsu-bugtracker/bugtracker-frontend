import { Link } from '@tanstack/react-router';
import { Info } from 'lucide-react';
import type { ReleaseDetailsDto } from '@/api/generated/model';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BUG_RESOLUTION_LABELS_RU } from '@/lib/bug-ui';
import { BUG_STATUS_LABELS_RU } from '@/lib/permissions';
import {
  RELEASE_STATUS_BADGE_CLASS,
  formatReleaseDate,
  formatReleaseVersion,
  isClosedNonFixedBug,
  isConfirmedFixBug,
  pluralizeRu,
} from '@/lib/release-ui';

interface ReleaseChangelogViewProps {
  projectId: string;
  projectName: string;
  release: ReleaseDetailsDto;
  canCreateNext: boolean;
  onCreateNext: () => void;
}

export function ReleaseChangelogView({
  projectId,
  projectName,
  release,
  canCreateNext,
  onCreateNext,
}: ReleaseChangelogViewProps) {
  const versionLabel = formatReleaseVersion(release.version);
  const releaseDateLabel = formatReleaseDate(
    release.releasedAt ?? release.plannedDate,
  );
  const bugs = release.bugs ?? [];
  const confirmedBugs = bugs.filter(isConfirmedFixBug);
  const pendingBugs = bugs.filter((bug) => bug.status !== 'CLOSED');
  const otherClosedBugs = bugs.filter(isClosedNonFixedBug);

  const subtitleCount =
    pendingBugs.length === 0 &&
    otherClosedBugs.length === 0 &&
    confirmedBugs.length > 0
      ? `${confirmedBugs.length} ${pluralizeRu(
          confirmedBugs.length,
          'подтверждённое исправление',
          'подтверждённых исправления',
          'подтверждённых исправлений',
        )}`
      : `${bugs.length} ${pluralizeRu(bugs.length, 'баг', 'бага', 'багов')} в составе`;

  const releaseNotesText = release.releaseNotes?.trim() ?? '';
  const bannerText =
    releaseNotesText ||
    'Релиз опубликован. Версия, дата и состав неизменяемы.';

  const trimmedDescription = release.description?.trim() ?? '';
  const showDescription =
    Boolean(trimmedDescription) &&
    !releaseNotesText.includes(trimmedDescription);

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
            className={RELEASE_STATUS_BADGE_CLASS.RELEASED}
          >
            Выпущен
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {releaseDateLabel} · {subtitleCount}
        </p>
      </div>

      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle className="text-base">Changelog {versionLabel}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <Alert className="border-blue-100 bg-blue-50/70 text-blue-900 [&>svg]:text-blue-600">
            <Info className="h-4 w-4" />
            <AlertDescription className="whitespace-pre-line text-blue-900">
              {bannerText}
            </AlertDescription>
          </Alert>

          {showDescription ? (
            <div className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
              {release.description}
            </div>
          ) : null}

          {bugs.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Без изменений
            </div>
          ) : (
            <div className="space-y-6">
              {confirmedBugs.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                        <th className="pb-3 pr-4">Баги</th>
                        <th className="pb-3 pr-4">Изменения</th>
                        <th className="pb-3 text-right">Результат</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {confirmedBugs.map((bug) => (
                        <tr key={bug.id}>
                          <td className="py-3.5 pr-4 whitespace-nowrap">
                            {bug.id ? (
                              <Link
                                to="/projects/$projectId/bugs/$bugId"
                                params={{ projectId, bugId: bug.id }}
                                className="font-semibold text-primary hover:underline"
                              >
                                {bug.key ?? '—'}
                              </Link>
                            ) : (
                              <span className="font-semibold">
                                {bug.key ?? '—'}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 pr-4 text-foreground">
                            {bug.title ?? 'Без названия'}
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap text-muted-foreground">
                            Закрыт · Исправлено в {versionLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {pendingBugs.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    Ожидают проверки · {pendingBugs.length}
                  </p>
                  <div className="divide-y rounded-lg border">
                    {pendingBugs.map((bug) => {
                      const statusLabel = bug.status
                        ? BUG_STATUS_LABELS_RU[bug.status]
                        : 'Открыт';
                      return (
                        <div
                          key={bug.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {bug.id ? (
                              <Link
                                to="/projects/$projectId/bugs/$bugId"
                                params={{ projectId, bugId: bug.id }}
                                className="shrink-0 font-semibold text-primary hover:underline"
                              >
                                {bug.key ?? '—'}
                              </Link>
                            ) : (
                              <span className="shrink-0 font-semibold">
                                {bug.key ?? '—'}
                              </span>
                            )}
                            <span className="truncate text-foreground">
                              {bug.title ?? 'Без названия'}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-4 text-xs">
                            <span className="font-medium text-amber-700">
                              {statusLabel}
                            </span>
                            <span className="text-muted-foreground">
                              Версия состава {versionLabel}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Публикация не меняет статус и резолюцию этих багов.
                  </p>
                </div>
              ) : null}

              {otherClosedBugs.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    Закрыты без исправления · {otherClosedBugs.length}
                  </p>
                  <div className="divide-y rounded-lg border">
                    {otherClosedBugs.map((bug) => {
                      const resolutionLabel = bug.resolution
                        ? BUG_RESOLUTION_LABELS_RU[bug.resolution]
                        : 'Без исправления';
                      return (
                        <div
                          key={bug.id}
                          className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            {bug.id ? (
                              <Link
                                to="/projects/$projectId/bugs/$bugId"
                                params={{ projectId, bugId: bug.id }}
                                className="shrink-0 font-semibold text-primary hover:underline"
                              >
                                {bug.key ?? '—'}
                              </Link>
                            ) : (
                              <span className="shrink-0 font-semibold">
                                {bug.key ?? '—'}
                              </span>
                            )}
                            <span className="truncate text-foreground">
                              {bug.title ?? 'Без названия'}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-4 text-xs text-muted-foreground">
                            <span>Закрыт · {resolutionLabel}</span>
                            <span>Версия состава {versionLabel}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-3">
        <Button asChild variant="outline">
          <Link to="/projects/$projectId/releases" params={{ projectId }}>
            К списку релизов
          </Link>
        </Button>
        {canCreateNext ? (
          <Button type="button" onClick={onCreateNext}>
            Создать следующий
          </Button>
        ) : null}
      </div>
    </div>
  );
}
