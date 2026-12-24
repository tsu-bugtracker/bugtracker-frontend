import { useMemo, useState } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { Download, FileBarChart } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import {
  exportProjectReport,
  useGetProjectDashboard,
  useGetProjectMetrics,
  useGetProjectPeriodReport,
} from '@/api/generated/analytics/analytics';
import type {
  BugDetailsDtoPriority,
  BugDetailsDtoStatus,
  ExportProjectReportFormat,
} from '@/api/generated/model';
import { useGetProject } from '@/api/generated/projects/projects';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { parseApiError } from '@/lib/api-error';
import { BUG_STATUS_BADGE_CLASS, formatShortDate } from '@/lib/bug-ui';
import {
  BUG_PRIORITY_LABELS_RU,
  BUG_STATUS_LABELS_RU,
  canManageProjectSettings,
} from '@/lib/permissions';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/reports/',
)({
  component: ReportsPage,
});

function toLocalDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMetricValue(
  value: number | null | undefined,
  options?: { multiplier?: number; suffix?: string },
): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  const scaled = options?.multiplier ? value * options.multiplier : value;
  return `${scaled.toFixed(1)}${options?.suffix ?? ''}`;
}

function getDefaultPeriod(): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - 30);
  return {
    from: toLocalDateInput(from),
    to: toLocalDateInput(to),
  };
}

function ReportsPage() {
  const { projectId } = Route.useParams();
  const defaultPeriod = useMemo(() => getDefaultPeriod(), []);
  const [from, setFrom] = useState(defaultPeriod.from);
  const [to, setTo] = useState(defaultPeriod.to);
  const [exportingFormat, setExportingFormat] =
    useState<ExportProjectReportFormat | null>(null);

  const projectQuery = useGetProject(projectId);
  const project = projectQuery.data;
  const isTeamLead = canManageProjectSettings(project?.myRole);

  const dashboardQuery = useGetProjectDashboard(projectId, {
    query: { enabled: isTeamLead },
  });
  const metricsQuery = useGetProjectMetrics(
    projectId,
    { from, to },
    { query: { enabled: isTeamLead } },
  );
  const periodQuery = useGetProjectPeriodReport(
    projectId,
    { from, to },
    { query: { enabled: isTeamLead } },
  );

  const dashboard = dashboardQuery.data;
  const metrics = metricsQuery.data;
  const periodReport = periodQuery.data;

  const isLoading =
    projectQuery.isLoading ||
    (isTeamLead &&
      (dashboardQuery.isLoading ||
        metricsQuery.isLoading ||
        periodQuery.isLoading));

  const primaryError =
    projectQuery.error ??
    dashboardQuery.error ??
    metricsQuery.error ??
    periodQuery.error;

  const parsedError = primaryError ? parseApiError(primaryError) : null;

  const statusChartData = useMemo(
    () =>
      (dashboard?.byStatus ?? []).map((item) => ({
        name:
          BUG_STATUS_LABELS_RU[item.key as BugDetailsDtoStatus] ??
          item.label ??
          item.key ??
          '—',
        count: item.count ?? 0,
      })),
    [dashboard?.byStatus],
  );

  const priorityChartData = useMemo(
    () =>
      (dashboard?.byPriority ?? []).map((item) => ({
        name:
          BUG_PRIORITY_LABELS_RU[item.key as BugDetailsDtoPriority] ??
          item.label ??
          item.key ??
          '—',
        count: item.count ?? 0,
      })),
    [dashboard?.byPriority],
  );

  const trendData = useMemo(
    () =>
      (metrics?.createdVsClosedTrend ?? []).map((point) => ({
        date: formatShortDate(point.date),
        created: point.createdCount ?? 0,
        closed: point.closedCount ?? 0,
      })),
    [metrics?.createdVsClosedTrend],
  );

  const handleExport = async (format: ExportProjectReportFormat) => {
    setExportingFormat(format);
    try {
      const response = await exportProjectReport(
        projectId,
        { format, from, to },
        { responseType: 'blob' },
      );
      const raw: unknown = response;
      const blob =
        raw instanceof Blob
          ? raw
          : new Blob([
              typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2),
            ]);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `report-${projectId}.${format.toLowerCase()}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`Отчёт (${format}) скачан`);
    } catch (error) {
      toast.error(parseApiError(error).message);
    } finally {
      setExportingFormat(null);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-56" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if ((!projectQuery.isLoading && !isTeamLead) || parsedError?.status === 403) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">
              Доступ к отчётам ограничен
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Просматривать аналитику и экспортировать отчёты может тимлид
              проекта.
            </p>
            <Button asChild variant="outline">
              <Link to="/projects/$projectId/bugs" params={{ projectId }}>
                Вернуться к багам
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (parsedError) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <Alert variant="destructive">
          <AlertDescription>{parsedError.message}</AlertDescription>
        </Alert>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void dashboardQuery.refetch();
            void metricsQuery.refetch();
            void periodQuery.refetch();
          }}
        >
          Повторить
        </Button>
      </div>
    );
  }

  const projectName = project?.name ?? 'Проект';
  const periodBugs = periodReport?.bugs ?? [];
  const totalBugs = dashboard?.totalBugs ?? 0;

  if (totalBugs === 0) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <nav className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link
            to="/projects/$projectId/bugs"
            params={{ projectId }}
            className="hover:text-foreground"
          >
            {projectName}
          </Link>
          <span>/</span>
          <span className="text-foreground">Отчёты</span>
        </nav>

        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Отчёты и аналитика
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Показатели качества, динамика багов и экспорт по проекту «
            {projectName}».
          </p>
        </div>

        <Card className="py-12">
          <CardContent className="flex flex-col items-center justify-center gap-3 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <FileBarChart className="size-6" />
            </span>
            <div className="max-w-md space-y-1">
              <h2 className="text-base font-semibold">
                Для отчёта пока нет данных
              </h2>
              <p className="text-sm text-muted-foreground">
                В проекте ещё нет зарегистрированных багов. Как только появятся
                первые дефекты, здесь отобразятся показатели качества, графики
                динамики и экспорт отчётов.
              </p>
            </div>
            <Button asChild variant="outline" className="mt-2">
              <Link to="/projects/$projectId/bugs" params={{ projectId }}>
                Перейти к багам
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <nav className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          to="/projects/$projectId/bugs"
          params={{ projectId }}
          className="hover:text-foreground"
        >
          {projectName}
        </Link>
        <span>/</span>
        <span className="text-foreground">Отчёты</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Отчёты и аналитика
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Показатели качества, динамика багов и экспорт по проекту «
            {projectName}».
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="report-from" className="text-xs">
              С даты
            </Label>
            <Input
              id="report-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="w-40"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="report-to" className="text-xs">
              По дату
            </Label>
            <Input
              id="report-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="w-40"
            />
          </div>
          {(['CSV', 'JSON', 'PDF'] as const).map((format) => (
            <Button
              key={format}
              type="button"
              variant="outline"
              size="sm"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport(format)}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {exportingFormat === format ? '...' : format}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Всего багов" value={dashboard?.totalBugs ?? 0} />
        <KpiCard label="Открыто" value={dashboard?.openBugs ?? 0} />
        <KpiCard
          label="Просрочено"
          value={dashboard?.overdueBugs ?? 0}
          highlight={(dashboard?.overdueBugs ?? 0) > 0}
        />
        <KpiCard
          label="Ср. решение (ч)"
          value={formatMetricValue(metrics?.avgResolutionTimeHours)}
        />
        <KpiCard
          label="Ср. проверка (ч)"
          value={formatMetricValue(metrics?.avgVerificationTimeHours)}
        />
        <KpiCard
          label="Переоткрытия"
          value={formatMetricValue(metrics?.reopenRate, {
            multiplier: 100,
            suffix: '%',
          })}
        />
      </div>

      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle className="text-base">
            Динамика: создано и закрыто за период
          </CardTitle>
        </CardHeader>
        <CardContent>
          {trendData.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              За выбранный период нет данных для графика.
            </p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="date"
                    fontSize={12}
                    minTickGap={28}
                    interval="preserveStartEnd"
                  />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="created"
                    name="Создано"
                    stroke="#2563eb"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="closed"
                    name="Закрыто"
                    stroke="#16a34a"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">
              Распределение по статусам
            </CardTitle>
          </CardHeader>
          <CardContent>
            {statusChartData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Нет данных.
              </p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar
                      dataKey="count"
                      name="Багов"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">
              Распределение по приоритетам
            </CardTitle>
          </CardHeader>
          <CardContent>
            {priorityChartData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Нет данных.
              </p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={priorityChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar
                      dataKey="count"
                      name="Багов"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">По компонентам</CardTitle>
          </CardHeader>
          <CardContent>
            {(dashboard?.byComponent ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Нет данных.</p>
            ) : (
              <div className="divide-y text-sm">
                {(dashboard?.byComponent ?? []).map((item) => {
                  const isUnassigned =
                    item.key === 'UNASSIGNED' || item.label === 'Unassigned';
                  return (
                    <div
                      key={item.key ?? item.label}
                      className="flex items-center justify-between py-2"
                    >
                      <span>
                        {isUnassigned
                          ? 'Без компонента'
                          : (item.label ?? item.key ?? 'Без компонента')}
                      </span>
                      <span className="font-semibold">{item.count ?? 0}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">По исполнителям</CardTitle>
          </CardHeader>
          <CardContent>
            {(dashboard?.byAssignee ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Нет данных.</p>
            ) : (
              <div className="divide-y text-sm">
                {(dashboard?.byAssignee ?? []).map((item) => {
                  const isUnassigned =
                    item.key === 'UNASSIGNED' || item.label === 'Unassigned';
                  return (
                    <div
                      key={item.key ?? item.label}
                      className="flex items-center justify-between py-2"
                    >
                      <span>
                        {isUnassigned
                          ? 'Не назначен'
                          : (item.label ?? item.key ?? 'Не назначен')}
                      </span>
                      <span className="font-semibold">{item.count ?? 0}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle className="text-base">
            Баги за период ({periodBugs.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {periodBugs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              За выбранный период багов не найдено.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                    <th className="pr-4 pb-2.5">Ключ</th>
                    <th className="pr-4 pb-2.5">Заголовок</th>
                    <th className="pr-4 pb-2.5">Статус</th>
                    <th className="pb-2.5 text-right">Создан</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {periodBugs.map((bug) => {
                    const status = bug.status ?? 'NEW';
                    return (
                      <tr key={bug.id}>
                        <td className="py-2.5 pr-4 whitespace-nowrap">
                          {bug.id ? (
                            <Link
                              to="/projects/$projectId/bugs/$bugId"
                              params={{ projectId, bugId: bug.id }}
                              className="font-semibold text-primary hover:underline"
                            >
                              {bug.key ?? '—'}
                            </Link>
                          ) : (
                            <span>{bug.key ?? '—'}</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4">{bug.title ?? '—'}</td>
                        <td className="py-2.5 pr-4 whitespace-nowrap">
                          <Badge
                            variant="outline"
                            className={BUG_STATUS_BADGE_CLASS[status]}
                          >
                            {BUG_STATUS_LABELS_RU[status]}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap text-muted-foreground">
                          {formatShortDate(bug.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function KpiCard({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string | number;
  highlight?: boolean;
}) {
  return (
    <Card className="gap-1 py-4">
      <CardContent className="space-y-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p
          className={`text-2xl font-bold ${
            highlight ? 'text-destructive' : 'text-foreground'
          }`}
        >
          {value}
        </p>
      </CardContent>
    </Card>
  );
}
