import { useEffect, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Folder, FolderPlus, Plus, Search } from 'lucide-react';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import { useListProjects } from '@/api/generated/projects/projects';
import type { ProjectSummaryDto } from '@/api/generated/model';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { parseCalendarDate } from '@/lib/date';
import { ROLE_LABELS_RU } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 6;

const PROJECT_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Черновик',
  ACTIVE: 'Активен',
  ARCHIVED: 'Архив',
};

const PROJECT_STATUS_CLASSES: Record<string, string> = {
  DRAFT: 'border-slate-200 bg-slate-50 text-slate-600',
  ACTIVE: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  ARCHIVED: 'border-slate-200 bg-slate-100 text-slate-500',
};

export const Route = createFileRoute('/_authenticated/projects/')({
  component: ProjectsPage,
});

function ProjectsPage() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(0);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [search]);

  const { data: profile } = useGetCurrentProfile();
  const canCreateProjects = profile?.canCreateProjects !== false;

  const { data, isPending } = useListProjects({
    search: debouncedSearch || undefined,
    page,
    size: PAGE_SIZE,
  });

  const items = data?.items ?? [];
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const currentPage = data?.page ?? page;
  const hasSearch = debouncedSearch.length > 0;

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(0);
  };

  const handleResetSearch = () => {
    setSearch('');
    setDebouncedSearch('');
    setPage(0);
  };

  const handlePageChange = (nextPage: number) => {
    setPage(Math.min(Math.max(nextPage, 0), Math.max(totalPages - 1, 0)));
  };

  return (
    <div className="p-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Рабочее пространство
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Мои проекты
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Проекты, в которых вы участвуете. Роль и доступ определяются
              отдельно для каждого проекта.
            </p>
          </div>

          {canCreateProjects && (
            <Button asChild className="shrink-0 gap-2">
              <Link to="/projects/new">
                <Plus className="size-4" />
                Создать проект
              </Link>
            </Button>
          )}
        </header>

        <div className="relative w-full max-w-md">
          <label htmlFor="project-search" className="sr-only">
            Поиск проектов
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="project-search"
            type="search"
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
            placeholder="Поиск по названию"
            className="pl-9"
          />
        </div>

        {isPending ? (
          <ProjectsSkeleton />
        ) : totalElements === 0 && !hasSearch ? (
          <EmptyProjects canCreateProjects={canCreateProjects} />
        ) : items.length === 0 && hasSearch ? (
          <NoSearchResults onReset={handleResetSearch} />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {items.map((project, index) => (
                <ProjectCard
                  key={project.id ?? `${project.name ?? 'project'}-${index}`}
                  project={project}
                />
              ))}
            </div>

            {totalElements > 0 && (
              <ProjectsPagination
                page={currentPage}
                totalPages={totalPages}
                totalElements={totalElements}
                onPageChange={handlePageChange}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ProjectCard({ project }: { project: ProjectSummaryDto }) {
  // A project is created as ACTIVE but stays a draft until bug tracking is
  // enabled (active tester added and team finalized).
  const displayStatus =
    project.status === 'ACTIVE' && project.bugTrackingEnabled === false
      ? 'DRAFT'
      : project.status;
  const statusLabel = displayStatus
    ? PROJECT_STATUS_LABELS[displayStatus]
    : undefined;
  const statusClassName = displayStatus
    ? PROJECT_STATUS_CLASSES[displayStatus]
    : undefined;

  return (
    <Card className="gap-4 p-5 transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
          <Folder className="size-5" />
        </span>

        {project.myRole && (
          <Badge variant="secondary">{ROLE_LABELS_RU[project.myRole]}</Badge>
        )}
      </div>

      <h2 className="line-clamp-2 text-base font-semibold">
        {project.name ?? 'Без названия'}
      </h2>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-muted/60 p-3">
          <p className="text-2xl font-semibold tabular-nums">
            {project.openBugsCount ?? 0}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Открытых багов</p>
        </div>

        <div className="rounded-lg bg-muted/60 p-3">
          <p className="text-2xl font-semibold tabular-nums">
            {project.membersCount ?? 0}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Участников</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          Срок:{' '}
          <span className="font-medium text-foreground">
            {formatProjectDate(project.endDate)}
          </span>
        </span>

        {statusLabel && (
          <Badge variant="outline" className={cn(statusClassName)}>
            {statusLabel}
          </Badge>
        )}
      </div>

      {project.id ? (
        <Button asChild variant="outline" className="w-full">
          <Link
            to="/projects/$projectId/bugs"
            params={{ projectId: project.id }}
          >
            Открыть проект
          </Link>
        </Button>
      ) : (
        <Button variant="outline" className="w-full" disabled>
          Открыть проект
        </Button>
      )}
    </Card>
  );
}

function ProjectsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: PAGE_SIZE }).map((_, index) => (
        <Card key={index} className="gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="size-10 rounded-lg" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>

          <Skeleton className="h-6 w-3/4" />

          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-20 rounded-lg" />
            <Skeleton className="h-20 rounded-lg" />
          </div>

          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>

          <Skeleton className="h-9 w-full" />
        </Card>
      ))}
    </div>
  );
}

function EmptyProjects({ canCreateProjects }: { canCreateProjects: boolean }) {
  return (
    <Card className="items-center gap-4 px-6 py-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-blue-50 text-blue-600">
        <FolderPlus className="size-8" />
      </span>

      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Пока нет проектов</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {canCreateProjects
            ? 'Создайте первый проект, чтобы собрать команду и завести баги.'
            : 'Дождитесь приглашения в проект или обратитесь к администратору для получения права создания проектов.'}
        </p>
      </div>

      {canCreateProjects && (
        <Button asChild className="gap-2">
          <Link to="/projects/new">
            <Plus className="size-4" />
            Создать первый проект
          </Link>
        </Button>
      )}
    </Card>
  );
}

function NoSearchResults({ onReset }: { onReset: () => void }) {
  return (
    <Card className="items-center gap-4 px-6 py-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Search className="size-8" />
      </span>

      <h2 className="text-lg font-semibold">Ничего не найдено</h2>

      <Button variant="outline" onClick={onReset}>
        Сбросить поиск
      </Button>
    </Card>
  );
}

interface ProjectsPaginationProps {
  page: number;
  totalPages: number;
  totalElements: number;
  onPageChange: (page: number) => void;
}

function ProjectsPagination({
  page,
  totalPages,
  totalElements,
  onPageChange,
}: ProjectsPaginationProps) {
  const from = page * PAGE_SIZE + 1;
  const to = Math.min((page + 1) * PAGE_SIZE, totalElements);
  const visiblePages = getVisiblePages(page, totalPages);

  return (
    <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        Показаны {from}–{to} из {totalElements}
      </p>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 0}
          >
            Назад
          </Button>

          {visiblePages.map((visiblePage, index) =>
            visiblePage === 'ellipsis' ? (
              <span
                key={`ellipsis-${index}`}
                className="px-1 text-sm text-muted-foreground"
              >
                …
              </span>
            ) : (
              <Button
                key={visiblePage}
                variant={visiblePage === page ? 'default' : 'outline'}
                size="sm"
                className="min-w-9"
                aria-current={visiblePage === page ? 'page' : undefined}
                onClick={() => onPageChange(visiblePage)}
              >
                {visiblePage + 1}
              </Button>
            ),
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages - 1}
          >
            Далее
          </Button>
        </div>
      )}
    </div>
  );
}

function getVisiblePages(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index);
  }

  const pages = new Set<number>([
    0,
    totalPages - 1,
    currentPage - 1,
    currentPage,
    currentPage + 1,
  ]);

  if (currentPage <= 3) {
    pages.add(1);
    pages.add(2);
  }

  if (currentPage >= totalPages - 4) {
    pages.add(totalPages - 2);
    pages.add(totalPages - 3);
  }

  const sortedPages = [...pages]
    .filter((value) => value >= 0 && value < totalPages)
    .sort((a, b) => a - b);

  const result: Array<number | 'ellipsis'> = [];

  sortedPages.forEach((value, index) => {
    if (index > 0 && value - sortedPages[index - 1] > 1) {
      result.push('ellipsis');
    }
    result.push(value);
  });

  return result;
}

function formatProjectDate(value?: string) {
  if (!value) {
    return '—';
  }

  const date = parseCalendarDate(value);

  if (!date) {
    return value;
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
