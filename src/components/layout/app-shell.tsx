import { useEffect, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import {
  Bell,
  Bug,
  ChevronDown,
  FileBarChart,
  LayoutGrid,
  LogOut,
  Menu,
  Rocket,
  Search,
  Settings,
  Shield,
  User,
  Users,
} from 'lucide-react';
import { useLogout } from '@/api/generated/auth/auth';
import { useListProjectBugs } from '@/api/generated/bugs/bugs';
import type { UserProfileDto } from '@/api/generated/model';
import { useListNotifications } from '@/api/generated/notifications/notifications';
import {
  useGetProject,
  useListProjects,
} from '@/api/generated/projects/projects';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ROLE_LABELS_RU } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';

interface AppShellProps {
  children: ReactNode;
  profile?: UserProfileDto;
  projectId?: string;
}

type ProjectNavTo =
  | '/projects/$projectId/bugs'
  | '/projects/$projectId/releases'
  | '/projects/$projectId/reports'
  | '/projects/$projectId/members'
  | '/projects/$projectId/settings';

const NAV_ITEMS: Array<{
  to: ProjectNavTo;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { to: '/projects/$projectId/bugs', label: 'Баги', icon: Bug },
  { to: '/projects/$projectId/releases', label: 'Релизы', icon: Rocket },
  { to: '/projects/$projectId/reports', label: 'Отчёты', icon: FileBarChart },
  { to: '/projects/$projectId/members', label: 'Участники', icon: Users },
  { to: '/projects/$projectId/settings', label: 'Настройки', icon: Settings },
];

function getSearchShortcutLabel(): string {
  if (typeof navigator === 'undefined') {
    return 'Ctrl+K';
  }
  const platform =
    (
      navigator as Navigator & {
        userAgentData?: { platform?: string };
      }
    ).userAgentData?.platform ??
    navigator.platform ??
    navigator.userAgent;
  return /mac|iphone|ipad|ipod/i.test(platform) ? '⌘K' : 'Ctrl+K';
}

export function AppShell({ children, profile, projectId }: AppShellProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useLocation({ select: (location) => location.pathname });
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const refreshToken = useAuthStore((state) => state.refreshToken);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { data: project, isPending: projectPending } = useGetProject(
    projectId ?? '',
    {
      query: { enabled: Boolean(projectId) },
    },
  );
  const { data: projectsResponse } = useListProjects({ size: 20 });
  const currentProjectSummary = projectsResponse?.items?.find(
    (item) => item.id === projectId,
  );
  const openBugsCount = currentProjectSummary?.openBugsCount;
  const resolvedProjectName = project?.name ?? currentProjectSummary?.name;
  const { data: notifications } = useListNotifications({
    unreadOnly: true,
    size: 1,
  });

  const normalizedSearch = searchQuery.trim();
  const searchEnabled = searchOpen && normalizedSearch.length > 0;

  const { data: bugResults, isPending: bugsPending } = useListProjectBugs(
    projectId ?? '',
    { search: normalizedSearch || undefined, size: 8 },
    { query: { enabled: searchEnabled && Boolean(projectId) } },
  );
  const { data: projectResults, isPending: projectsPending } = useListProjects(
    { search: normalizedSearch || undefined, size: 8 },
    { query: { enabled: searchEnabled && !projectId } },
  );

  const logoutMutation = useLogout();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isKKey = event.code === 'KeyK' || event.key.toLowerCase() === 'k';
      if ((event.metaKey || event.ctrlKey) && !event.altKey && isKKey) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const displayName = profile?.fullName || profile?.email || 'Пользователь';
  const initials = displayName.slice(0, 2).toUpperCase();
  const unreadCount = notifications?.unreadCount ?? 0;
  const searchPlaceholder = projectId
    ? 'Поиск по ID и тексту'
    : 'Поиск по названию проекта';
  const searchShortcutLabel = getSearchShortcutLabel();
  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(`${path}/`);

  const goToProject = (id: string) => {
    navigate({ to: '/projects/$projectId/bugs', params: { projectId: id } });
  };

  const handleLogout = () => {
    logoutMutation.mutate(
      { data: { refreshToken: refreshToken ?? undefined } },
      {
        onSettled: () => {
          clearAuth();
          queryClient.clear();
          navigate({ to: '/login' });
        },
      },
    );
  };

  const handleSearchOpenChange = (open: boolean) => {
    setSearchOpen(open);
    if (open) {
      setSearchQuery('');
    }
  };

  const renderProjectSidebarContent = (onNavigate?: () => void) => (
    <>
      <div className="border-b px-4 py-4">
        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground">
          РАБОЧЕЕ ПРОСТРАНСТВО
        </p>
        {projectPending && !resolvedProjectName ? (
          <Skeleton className="mt-1 h-5 w-36" />
        ) : (
          <p className="mt-1 truncate text-sm font-semibold">
            {resolvedProjectName ?? 'Проект'}
          </p>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(
            `/projects/${projectId}/${item.to.split('/').pop()}`,
          );

          return (
            <Link
              key={item.to}
              to={item.to}
              params={{ projectId: projectId ?? '' }}
              onClick={onNavigate}
              className={cn(
                'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span>{item.label}</span>
              {item.to === '/projects/$projectId/bugs' &&
                typeof openBugsCount === 'number' && (
                  <span className="ml-auto text-xs font-medium">
                    {openBugsCount}
                  </span>
                )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t p-3">
        <p className="px-2 pb-2 text-[11px] font-semibold tracking-wide text-muted-foreground">
          РОЛЬ В ПРОЕКТЕ
        </p>
        <div className="px-2">
          {projectPending ? (
            <Skeleton className="h-5 w-24 rounded-full" />
          ) : project?.myRole ? (
            <Badge variant="secondary">{ROLE_LABELS_RU[project.myRole]}</Badge>
          ) : (
            <Badge variant="outline">—</Badge>
          )}
        </div>
        <Separator className="my-3" />
        <Link
          to="/projects"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <LayoutGrid className="size-4" />
          Мои проекты
        </Link>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 h-14 shrink-0 overflow-x-clip border-b bg-card">
        <div className="flex h-full items-center gap-1.5 px-2 sm:gap-3 sm:px-4">
          {projectId && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0 md:hidden"
              aria-label="Меню проекта"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="size-5" />
            </Button>
          )}

          <Link to="/projects" className="flex shrink-0 items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-md bg-blue-600 text-sm font-bold text-white">
              bt
            </span>
            <span className="hidden text-base font-semibold tracking-tight sm:inline">
              BugTrack
            </span>
          </Link>

          <Separator
            orientation="vertical"
            className="mx-1 h-6 shrink-0 sm:mx-0"
          />

          {projectId ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="max-w-32 min-w-0 shrink justify-between gap-1.5 px-2 sm:max-w-44 sm:gap-2 lg:max-w-56"
                >
                  <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                    <LayoutGrid className="size-4 shrink-0 text-muted-foreground" />
                    {projectPending && !resolvedProjectName ? (
                      <Skeleton className="h-4 w-20 sm:w-24" />
                    ) : (
                      <span className="truncate">
                        {resolvedProjectName ?? 'Проект'}
                      </span>
                    )}
                  </span>
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-60">
                <DropdownMenuLabel>Проекты</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {(projectsResponse?.items ?? []).map((item) =>
                  item.id ? (
                    <DropdownMenuItem
                      key={item.id}
                      onSelect={() => goToProject(item.id as string)}
                    >
                      <span
                        className={cn(
                          'truncate',
                          item.id === projectId && 'font-medium text-blue-600',
                        )}
                      >
                        {item.name ?? 'Без названия'}
                      </span>
                    </DropdownMenuItem>
                  ) : null,
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link
              to="/projects"
              className="truncate text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Мои проекты
            </Link>
          )}

          <div className="flex min-w-8 flex-1 justify-end lg:justify-center lg:px-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden h-9 w-full max-w-md items-center gap-2 rounded-md border border-input bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted lg:flex"
            >
              <Search className="size-4 shrink-0" />
              <span className="flex-1 truncate text-left">
                {searchPlaceholder}
              </span>
              <kbd className="pointer-events-none shrink-0 rounded border bg-background px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                {searchShortcutLabel}
              </kbd>
            </button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0 lg:hidden"
              aria-label={searchPlaceholder}
              onClick={() => setSearchOpen(true)}
            >
              <Search className="size-4" />
            </Button>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="gap-1.5 px-2 sm:gap-2"
            >
              <Link to="/notifications" aria-label="Лента уведомлений">
                <Bell className="size-4 shrink-0" />
                <span className="hidden sm:inline">Лента</span>
                {unreadCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] leading-none font-semibold text-white tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1 px-1.5 sm:gap-2 sm:px-2"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                    {initials}
                  </span>
                  <span className="hidden max-w-32 truncate sm:inline">
                    {displayName}
                  </span>
                  <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <span className="block truncate text-sm font-medium">
                    {displayName}
                  </span>
                  {profile?.fullName && profile.email && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {profile.email}
                    </span>
                  )}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/profile">
                    <User className="size-4" />
                    Профиль
                  </Link>
                </DropdownMenuItem>
                {profile?.isAdmin && (
                  <DropdownMenuItem asChild>
                    <Link to="/admin">
                      <Shield className="size-4" />
                      Администрирование
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={handleLogout}>
                  <LogOut className="size-4" />
                  Выйти
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {projectId && (
          <aside className="hidden w-60 shrink-0 flex-col border-r bg-card md:flex">
            {renderProjectSidebarContent()}
          </aside>
        )}

        <main className="min-w-0 flex-1">{children}</main>
      </div>

      {projectId && (
        <Dialog open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <DialogContent className="top-0 left-0 flex h-full w-64 max-w-[85vw] translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-y-0 border-l-0 p-0 duration-300 ease-out data-[state=closed]:fade-out-100 data-[state=closed]:zoom-out-100 data-[state=closed]:slide-out-to-left data-[state=open]:fade-in-100 data-[state=open]:zoom-in-100 data-[state=open]:slide-in-from-left md:hidden">
            <DialogHeader className="sr-only">
              <DialogTitle>Навигация по проекту</DialogTitle>
              <DialogDescription>
                Разделы проекта {resolvedProjectName ?? ''}
              </DialogDescription>
            </DialogHeader>
            {renderProjectSidebarContent(() => setMobileNavOpen(false))}
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={searchOpen} onOpenChange={handleSearchOpenChange}>
        <DialogContent
          showCloseButton={false}
          className="top-[20%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
        >
          <DialogHeader className="border-b px-4 py-3">
            <DialogTitle className="text-sm font-medium">
              Быстрый поиск
            </DialogTitle>
            <DialogDescription className="sr-only">
              {projectId
                ? 'Поиск багов по ID и тексту'
                : 'Поиск проектов по названию'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2 border-b px-4 py-2">
            <Search className="size-4 text-muted-foreground" />
            <Input
              autoFocus
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={searchPlaceholder}
              className="h-9 border-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
            />
            <kbd className="pointer-events-none rounded border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {searchShortcutLabel}
            </kbd>
          </div>

          <div className="max-h-80 overflow-y-auto p-2">
            {normalizedSearch.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {projectId
                  ? 'Введите ID или текст бага'
                  : 'Введите название проекта'}
              </p>
            ) : projectId ? (
              bugsPending ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  Поиск…
                </p>
              ) : (bugResults?.items ?? []).length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  Ничего не найдено
                </p>
              ) : (
                (bugResults?.items ?? []).map((bug) => (
                  <button
                    key={bug.id ?? bug.key}
                    type="button"
                    onClick={() => {
                      const targetProjectId = bug.projectId ?? projectId;
                      if (targetProjectId && bug.id) {
                        void navigate({
                          to: '/projects/$projectId/bugs/$bugId',
                          params: {
                            projectId: targetProjectId,
                            bugId: bug.id,
                          },
                        });
                      } else if (targetProjectId) {
                        goToProject(targetProjectId);
                      }
                      handleSearchOpenChange(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-muted"
                  >
                    <Bug className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {bug.key ? `${bug.key} · ` : ''}
                        {bug.title ?? 'Без названия'}
                      </span>
                    </span>
                  </button>
                ))
              )
            ) : projectsPending ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                Поиск…
              </p>
            ) : (projectResults?.items ?? []).length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                Ничего не найдено
              </p>
            ) : (
              (projectResults?.items ?? []).map((item) =>
                item.id ? (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      goToProject(item.id as string);
                      handleSearchOpenChange(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-muted"
                  >
                    <LayoutGrid className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {item.name ?? 'Без названия'}
                      </span>
                      {item.description && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.description}
                        </span>
                      )}
                    </span>
                  </button>
                ) : null,
              )
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
