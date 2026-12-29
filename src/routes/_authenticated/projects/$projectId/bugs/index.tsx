import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  AlertCircle,
  Bug,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
} from 'lucide-react';
import type {
  BugSummaryDtoPriority,
  BugSummaryDtoStatus,
} from '@/api/generated/model';
import { useGetProjectDashboard } from '@/api/generated/analytics/analytics';
import { useListProjectBugs } from '@/api/generated/bugs/bugs';
import {
  useGetMyTasks,
  useGetProjectBacklog,
} from '@/api/generated/planning/planning';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import { useGetProject, useListTeam } from '@/api/generated/projects/projects';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  BUG_PRIORITY_DOT_CLASS,
  BUG_PRIORITY_WEIGHT,
  BUG_STATUS_BADGE_CLASS,
  formatShortDate,
  formatShortName,
} from '@/lib/bug-ui';
import {
  BUG_PRIORITY_LABELS_RU,
  BUG_STATUS_LABELS_RU,
  canCreateBug,
  isObserver,
} from '@/lib/permissions';
import { cn } from '@/lib/utils';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/bugs/',
)({
  component: BugsPage,
});

const PAGE_SIZE = 10;

type StatusFilter = 'ACTIVE' | 'ALL' | BugSummaryDtoStatus;
type PriorityFilter = 'ALL' | BugSummaryDtoPriority;
type AssigneeFilter = 'ALL' | 'unassigned' | 'my' | string;
type DeadlineFilter = 'ALL' | 'overdue';
type SortBy = 'priority' | 'deadline' | 'newest';

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'ACTIVE', label: 'Активные баги' },
  { value: 'ALL', label: 'Все статусы' },
  { value: 'NEW', label: BUG_STATUS_LABELS_RU.NEW },
  { value: 'PLANNED', label: BUG_STATUS_LABELS_RU.PLANNED },
  { value: 'IN_PROGRESS', label: BUG_STATUS_LABELS_RU.IN_PROGRESS },
  { value: 'NEEDS_INFO', label: BUG_STATUS_LABELS_RU.NEEDS_INFO },
  { value: 'IN_REVIEW', label: BUG_STATUS_LABELS_RU.IN_REVIEW },
  { value: 'RETURNED', label: BUG_STATUS_LABELS_RU.RETURNED },
  { value: 'CLOSED', label: BUG_STATUS_LABELS_RU.CLOSED },
  { value: 'REOPENED', label: BUG_STATUS_LABELS_RU.REOPENED },
];

const PRIORITY_OPTIONS: ReadonlyArray<{
  value: PriorityFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Все приоритеты' },
  { value: 'CRITICAL', label: BUG_PRIORITY_LABELS_RU.CRITICAL },
  { value: 'HIGH', label: BUG_PRIORITY_LABELS_RU.HIGH },
  { value: 'MEDIUM', label: BUG_PRIORITY_LABELS_RU.MEDIUM },
  { value: 'LOW', label: BUG_PRIORITY_LABELS_RU.LOW },
];

function getTodayLabel(): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

function BugsPage() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<AssigneeFilter>('ALL');
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortBy>('priority');
  const [page, setPage] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const projectQuery = useGetProject(projectId);
  const teamQuery = useListTeam(projectId);
  const profileQuery = useGetCurrentProfile();

  const project = projectQuery.data;
  const myRole = project?.myRole;
  const canViewDashboard = myRole === 'TEAM_LEAD';
  const canUseBacklogEndpoint =
    myRole === 'TEAM_LEAD' || myRole === 'DEVELOPER';
  const isNonLead = Boolean(myRole) && !canViewDashboard;

  const dashboardQuery = useGetProjectDashboard(projectId, {
    query: { enabled: canViewDashboard },
  });
  const totalCountQuery = useListProjectBugs(
    projectId,
    { size: 1 },
    { query: { enabled: isNonLead } },
  );
  const closedCountQuery = useListProjectBugs(
    projectId,
    { status: 'CLOSED', size: 1 },
    { query: { enabled: isNonLead } },
  );
  const overdueCountQuery = useListProjectBugs(
    projectId,
    { overdue: true, size: 1 },
    { query: { enabled: isNonLead } },
  );

  const useBacklogQuery =
    assigneeFilter === 'unassigned' && canUseBacklogEndpoint;

  const listBugsQuery = useListProjectBugs(
    projectId,
    {
      search: debouncedSearch || undefined,
      status:
        statusFilter !== 'ALL' && statusFilter !== 'ACTIVE'
          ? statusFilter
          : undefined,
      priority: priorityFilter !== 'ALL' ? priorityFilter : undefined,
      assigneeId:
        assigneeFilter !== 'ALL' &&
        assigneeFilter !== 'unassigned' &&
        assigneeFilter !== 'my'
          ? assigneeFilter
          : undefined,
      overdue: deadlineFilter === 'overdue' ? true : undefined,
      page,
      size: PAGE_SIZE,
    },
    {
      query: {
        enabled: assigneeFilter !== 'my' && !useBacklogQuery,
        placeholderData: keepPreviousData,
      },
    },
  );

  const backlogQuery = useGetProjectBacklog(
    projectId,
    {
      priority: priorityFilter !== 'ALL' ? [priorityFilter] : undefined,
      page,
      size: PAGE_SIZE,
    },
    {
      query: {
        enabled: useBacklogQuery,
        placeholderData: keepPreviousData,
      },
    },
  );

  const myTasksQuery = useGetMyTasks(
    {
      projectId,
      status:
        statusFilter !== 'ALL' && statusFilter !== 'ACTIVE'
          ? [statusFilter]
          : undefined,
      page,
      size: PAGE_SIZE,
    },
    {
      query: {
        enabled: assigneeFilter === 'my',
        placeholderData: keepPreviousData,
      },
    },
  );

  const activeQuery = useBacklogQuery
    ? backlogQuery
    : assigneeFilter === 'my'
      ? myTasksQuery
      : listBugsQuery;

  const dashboard = dashboardQuery.data;
  const members = teamQuery.data?.members ?? [];
  const profile = profileQuery.data;

  const projectName = project?.name ?? 'Проект';
  const isArchived = project?.status === 'ARCHIVED';
  const bugTrackingEnabled = project?.bugTrackingEnabled ?? true;
  const canCreate = canCreateBug(myRole) && bugTrackingEnabled && !isArchived;
  const observerMode = isObserver(myRole);

  const kpiPending =
    projectQuery.isPending ||
    (canViewDashboard
      ? dashboardQuery.isPending
      : totalCountQuery.isPending ||
        closedCountQuery.isPending ||
        overdueCountQuery.isPending);
  const totalInProject = canViewDashboard
    ? (dashboard?.totalBugs ?? 0)
    : (totalCountQuery.data?.totalElements ?? 0);
  const overdueInProject = canViewDashboard
    ? (dashboard?.overdueBugs ?? 0)
    : (overdueCountQuery.data?.totalElements ?? 0);
  const openInProject = canViewDashboard
    ? (dashboard?.openBugs ?? 0)
    : Math.max(0, totalInProject - (closedCountQuery.data?.totalElements ?? 0));

  const hasActiveFilters =
    debouncedSearch.length > 0 ||
    statusFilter !== 'ACTIVE' ||
    priorityFilter !== 'ALL' ||
    assigneeFilter !== 'ALL' ||
    deadlineFilter !== 'ALL';

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('ACTIVE');
    setPriorityFilter('ALL');
    setAssigneeFilter('ALL');
    setDeadlineFilter('ALL');
    setPage(0);
  };

  const processedBugs = useMemo(() => {
    const rawItems = activeQuery.data?.items ?? [];

    const filtered = rawItems.filter((bug) => {
      if (statusFilter === 'ACTIVE' && bug.status === 'CLOSED') {
        return false;
      }
      if (
        assigneeFilter !== 'ALL' &&
        statusFilter !== 'ALL' &&
        statusFilter !== 'ACTIVE' &&
        bug.status !== statusFilter
      ) {
        return false;
      }
      if (priorityFilter !== 'ALL' && bug.priority !== priorityFilter) {
        return false;
      }
      if (deadlineFilter === 'overdue' && !bug.overdue) {
        return false;
      }
      if (assigneeFilter === 'unassigned' && bug.assignee) {
        return false;
      }
      if (debouncedSearch && (useBacklogQuery || assigneeFilter === 'my')) {
        const needle = debouncedSearch.toLowerCase();
        const hay = `${bug.key ?? ''} ${bug.title ?? ''}`.toLowerCase();
        if (!hay.includes(needle)) {
          return false;
        }
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'priority') {
        const weightA = a.priority ? BUG_PRIORITY_WEIGHT[a.priority] : 0;
        const weightB = b.priority ? BUG_PRIORITY_WEIGHT[b.priority] : 0;
        if (weightB !== weightA) {
          return weightB - weightA;
        }
      }

      if (sortBy === 'deadline') {
        const timeA = a.deadline
          ? new Date(a.deadline).getTime()
          : Number.MAX_SAFE_INTEGER;
        const timeB = b.deadline
          ? new Date(b.deadline).getTime()
          : Number.MAX_SAFE_INTEGER;
        if (timeA !== timeB) {
          return timeA - timeB;
        }
      }

      const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return createdB - createdA;
    });
  }, [
    activeQuery.data?.items,
    assigneeFilter,
    debouncedSearch,
    deadlineFilter,
    priorityFilter,
    sortBy,
    statusFilter,
    useBacklogQuery,
  ]);

  const totalElements =
    assigneeFilter === 'ALL' &&
    statusFilter === 'ACTIVE' &&
    !debouncedSearch &&
    priorityFilter === 'ALL' &&
    deadlineFilter === 'ALL'
      ? (activeQuery.data?.totalElements ?? processedBugs.length)
      : (activeQuery.data?.totalElements ?? processedBugs.length);
  const totalPages = Math.max(1, activeQuery.data?.totalPages ?? 1);

  const isLoading = projectQuery.isPending || activeQuery.isPending;
  const isInitialLoading =
    projectQuery.isPending ||
    (kpiPending && activeQuery.isPending && !activeQuery.isPlaceholderData);
  const isCompletelyEmpty =
    !isLoading &&
    !kpiPending &&
    totalInProject === 0 &&
    !hasActiveFilters &&
    processedBugs.length === 0;

  let subtitle = `${projectName} · ${getTodayLabel()}`;
  if (observerMode) {
    subtitle = `${projectName} · режим просмотра`;
  } else if (isCompletelyEmpty) {
    subtitle = `${projectName} · багов пока нет`;
  } else if (debouncedSearch) {
    subtitle = `${projectName} · поиск по бэклогу`;
  } else if (assigneeFilter === 'unassigned') {
    subtitle = `${projectName} · только свободные баги`;
  } else if (assigneeFilter === 'my') {
    subtitle = `${projectName} · задачи ${formatShortName(profile)}`;
  } else if (deadlineFilter === 'overdue') {
    subtitle = `${projectName} · просроченные баги`;
  }

  const startItem = processedBugs.length === 0 ? 0 : page * PAGE_SIZE + 1;
  const endItem = page * PAGE_SIZE + processedBugs.length;

  return (
    <div className="p-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <nav
              aria-label="Хлебные крошки"
              className="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              {projectQuery.isPending ? (
                <Skeleton className="h-3.5 w-28" />
              ) : (
                <span>{projectName}</span>
              )}
              <span>/</span>
              <span>Баги</span>
            </nav>

            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Баги</h1>
            {projectQuery.isPending ? (
              <Skeleton className="mt-1.5 h-4 w-48" />
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
            )}
          </div>

          {canCreate && (
            <Button asChild className="shrink-0 gap-2">
              <Link to="/projects/$projectId/bugs/new" params={{ projectId }}>
                <Plus className="size-4" />
                Новый баг
              </Link>
            </Button>
          )}
        </header>

        {observerMode && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            Можно искать, фильтровать и открывать баги. Создавать баги и брать
            их в работу — недоступно.
          </div>
        )}

        {!bugTrackingEnabled && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Создание багов недоступно: в проекте нет активного тестировщика.{' '}
            <Link
              to="/projects/$projectId/members"
              params={{ projectId }}
              className="font-medium underline"
            >
              Перейти к участникам
            </Link>
          </div>
        )}

        {isInitialLoading ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Card key={idx}>
                  <CardContent className="p-5">
                    <Skeleton className="h-8 w-16" />
                    <Skeleton className="mt-2 h-3.5 w-24" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <Card>
              <CardContent className="space-y-3 p-6">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-10 w-full" />
                ))}
              </CardContent>
            </Card>
          </>
        ) : isCompletelyEmpty ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <Bug className="size-6" />
              </div>
              <h2 className="text-lg font-semibold">В проекте ещё нет багов</h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                Зарегистрируйте первый дефект — команда сможет взять его в
                работу.
              </p>
              {canCreate && (
                <Button asChild className="mt-5">
                  <Link
                    to="/projects/$projectId/bugs/new"
                    params={{ projectId }}
                  >
                    Новый баг
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Card>
                <CardContent className="p-5">
                  {kpiPending ? (
                    <Skeleton className="h-8 w-16" />
                  ) : (
                    <p className="text-2xl font-semibold">{openInProject}</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    открытых багов
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  {kpiPending ? (
                    <Skeleton className="h-8 w-16" />
                  ) : (
                    <p className="text-2xl font-semibold text-red-600">
                      {overdueInProject}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    просрочено
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  {kpiPending ? (
                    <Skeleton className="h-8 w-16" />
                  ) : (
                    <p className="text-2xl font-semibold">{totalInProject}</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    всего в проекте
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Поиск по ID, заголовку или описанию"
                      className="pl-9"
                    />
                  </div>

                  <Select
                    value={sortBy}
                    onValueChange={(value) => setSortBy(value as SortBy)}
                  >
                    <SelectTrigger className="w-full sm:w-56">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="priority">
                        Сортировка: приоритет
                      </SelectItem>
                      <SelectItem value="deadline">Сортировка: срок</SelectItem>
                      <SelectItem value="newest">Сортировка: новые</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Select
                    value={statusFilter}
                    onValueChange={(value) => {
                      setStatusFilter(value as StatusFilter);
                      setPage(0);
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={priorityFilter}
                    onValueChange={(value) => {
                      setPriorityFilter(value as PriorityFilter);
                      setPage(0);
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={assigneeFilter}
                    onValueChange={(value) => {
                      setAssigneeFilter(value);
                      setPage(0);
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Все исполнители</SelectItem>
                      <SelectItem value="unassigned">
                        Без исполнителя
                      </SelectItem>
                      <SelectItem value="my">Мои задачи</SelectItem>
                      {members.map((member) => {
                        const userId = member.user?.id;
                        if (!userId) {
                          return null;
                        }
                        return (
                          <SelectItem key={userId} value={userId}>
                            {formatShortName(member.user)}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>

                  <Select
                    value={deadlineFilter}
                    onValueChange={(value) => {
                      setDeadlineFilter(value as DeadlineFilter);
                      setPage(0);
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Любой срок</SelectItem>
                      <SelectItem value="overdue">Просроченные</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              {isLoading || kpiPending ? (
                <Skeleton className="h-4 w-28" />
              ) : (
                <span>
                  Найдено {processedBugs.length} из {totalInProject}
                </span>
              )}
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs text-primary"
                  onClick={resetFilters}
                >
                  Сбросить фильтры
                </Button>
              )}
            </div>

            {!isLoading && processedBugs.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Search className="size-5" />
                  </div>
                  <h2 className="text-lg font-semibold">Ничего не найдено</h2>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    По выбранным параметрам багов нет. Проверьте запрос или
                    сбросьте фильтры.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4"
                    onClick={resetFilters}
                  >
                    Сбросить фильтры
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <Card
                className={cn(
                  activeQuery.isPlaceholderData &&
                    'opacity-60 transition-opacity',
                )}
              >
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-4 sm:pl-6">ID</TableHead>
                        <TableHead>Заголовок</TableHead>
                        <TableHead>Статус</TableHead>
                        <TableHead>Приоритет</TableHead>
                        <TableHead>Ответственный</TableHead>
                        <TableHead className="pr-4 sm:pr-6">Срок</TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {isLoading
                        ? Array.from({ length: 5 }).map((_, rowIndex) => (
                            <TableRow key={rowIndex}>
                              <TableCell className="pl-6">
                                <Skeleton className="h-4 w-14" />
                              </TableCell>
                              <TableCell>
                                <Skeleton className="h-4 w-64" />
                              </TableCell>
                              <TableCell>
                                <Skeleton className="h-5 w-24 rounded-full" />
                              </TableCell>
                              <TableCell>
                                <Skeleton className="h-4 w-24" />
                              </TableCell>
                              <TableCell>
                                <Skeleton className="h-4 w-28" />
                              </TableCell>
                              <TableCell className="pr-6">
                                <Skeleton className="h-4 w-20" />
                              </TableCell>
                            </TableRow>
                          ))
                        : processedBugs.map((bug, index) => {
                            const priority =
                              bug.priority ?? bug.recommendedPriority;
                            const labels = bug.labels ?? [];

                            return (
                              <TableRow
                                key={bug.id ?? bug.key ?? `bug-${index}`}
                                className="cursor-pointer"
                                onClick={() => {
                                  if (bug.id) {
                                    void navigate({
                                      to: '/projects/$projectId/bugs/$bugId',
                                      params: { projectId, bugId: bug.id },
                                    });
                                  }
                                }}
                              >
                                <TableCell className="pl-4 sm:pl-6">
                                  <Link
                                    to="/projects/$projectId/bugs/$bugId"
                                    params={{
                                      projectId,
                                      bugId: bug.id ?? '',
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                    className="font-medium text-primary hover:underline"
                                  >
                                    {bug.key ?? '—'}
                                  </Link>
                                </TableCell>

                                <TableCell className="max-w-[180px] sm:max-w-[200px] lg:max-w-[360px]">
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-foreground">
                                      {bug.title ?? 'Без названия'}
                                    </p>
                                    {labels.length > 0 && (
                                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                        {labels
                                          .map((label) => `#${label.name}`)
                                          .join(' · ')}
                                      </p>
                                    )}
                                  </div>
                                </TableCell>

                                <TableCell>
                                  {bug.status ? (
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        'whitespace-nowrap',
                                        BUG_STATUS_BADGE_CLASS[bug.status],
                                      )}
                                    >
                                      {BUG_STATUS_LABELS_RU[bug.status]}
                                    </Badge>
                                  ) : (
                                    '—'
                                  )}
                                </TableCell>

                                <TableCell>
                                  {priority ? (
                                    <div className="flex items-center gap-2 text-sm whitespace-nowrap">
                                      <span
                                        className={cn(
                                          'size-2 shrink-0 rounded-full',
                                          BUG_PRIORITY_DOT_CLASS[priority],
                                        )}
                                      />
                                      <span>
                                        {BUG_PRIORITY_LABELS_RU[priority]}
                                      </span>
                                    </div>
                                  ) : (
                                    '—'
                                  )}
                                </TableCell>

                                <TableCell>
                                  <span className="text-sm whitespace-nowrap text-muted-foreground">
                                    {bug.assignee
                                      ? formatShortName(bug.assignee)
                                      : 'Без исполнителя'}
                                  </span>
                                </TableCell>

                                <TableCell className="pr-4 sm:pr-6">
                                  {!bug.deadline ? (
                                    <span className="text-sm whitespace-nowrap text-muted-foreground">
                                      Без срока
                                    </span>
                                  ) : (
                                    <span
                                      className={cn(
                                        'inline-flex items-center gap-1.5 text-sm whitespace-nowrap',
                                        bug.overdue
                                          ? 'font-medium text-red-600'
                                          : 'text-muted-foreground',
                                      )}
                                    >
                                      {bug.overdue && (
                                        <AlertCircle className="size-3.5 shrink-0" />
                                      )}
                                      {formatShortDate(bug.deadline)}
                                    </span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                    </TableBody>
                  </Table>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between border-t px-6 py-3 text-xs text-muted-foreground">
                      <span>
                        {startItem}–{endItem} из {totalElements}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={page === 0}
                          onClick={() => setPage((p) => Math.max(0, p - 1))}
                        >
                          <ChevronLeft className="size-4" />
                          Назад
                        </Button>
                        <span className="px-2 font-medium text-foreground">
                          {page + 1} / {totalPages}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={page + 1 >= totalPages}
                          onClick={() =>
                            setPage((p) => Math.min(totalPages - 1, p + 1))
                          }
                        >
                          Далее
                          <ChevronRight className="size-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {assigneeFilter === 'unassigned' && processedBugs.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Откройте баг, чтобы взять его в работу: исполнитель фиксируется
                в карточке.
              </p>
            )}

            {assigneeFilter === 'my' && processedBugs.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Показаны баги, где вы исполнитель. Откройте баг, чтобы обновить
                статус.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
