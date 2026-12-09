import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Info } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getGetBugHistoryQueryKey,
  getGetBugQueryKey,
  getListProjectBugsQueryKey,
  useGetBug,
} from '@/api/generated/bugs/bugs';
import { FixPlanRequestPriority } from '@/api/generated/model';
import {
  getGetMyTasksQueryKey,
  getGetProjectBacklogQueryKey,
  usePlanBugFix,
} from '@/api/generated/planning/planning';
import {
  useGetProject,
  useListTeam,
} from '@/api/generated/projects/projects';
import { useListProjectReleases } from '@/api/generated/releases/releases';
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
  BUG_PRIORITY_DOT_CLASS,
  BUG_STATUS_BADGE_CLASS,
  formatShortName,
  getDaysSince,
} from '@/lib/bug-ui';
import { BUG_PRIORITY_LABELS_RU, BUG_STATUS_LABELS_RU } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/bugs/$bugId/plan',
)({
  component: BugPlanPage,
});

const priorityValues = [
  FixPlanRequestPriority.LOW,
  FixPlanRequestPriority.MEDIUM,
  FixPlanRequestPriority.HIGH,
  FixPlanRequestPriority.CRITICAL,
] as const;

function toDateInputValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function BugPlanPage() {
  const { projectId, bugId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const projectQuery = useGetProject(projectId);
  const bugQuery = useGetBug(bugId);
  const membersQuery = useListTeam(projectId);
  const releasesQuery = useListProjectReleases(projectId);
  const planMutation = usePlanBugFix();

  const project = projectQuery.data;
  const bug = bugQuery.data;
  const role = project?.myRole;
  const isArchived = project?.status === 'ARCHIVED';
  const recommendedPriority =
    bug?.recommendedPriority ?? bug?.priority ?? FixPlanRequestPriority.MEDIUM;

  const formSchema = z
    .object({
      priority: z.enum(priorityValues),
      priorityChangeReason: z.string().optional(),
      deadline: z.string().optional(),
      assigneeId: z.string().optional(),
      targetReleaseId: z.string().optional(),
      rationale: z.string().trim().min(1, 'Укажите основание планирования'),
    })
    .superRefine((values, ctx) => {
      if (
        values.priority !== recommendedPriority &&
        !values.priorityChangeReason?.trim()
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['priorityChangeReason'],
          message:
            'Укажите причину изменения приоритета, так как он отличается от рекомендации',
        });
      }
    });

  type PlanFormValues = z.infer<typeof formSchema>;

  const form = useForm<PlanFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      priority: recommendedPriority,
      priorityChangeReason: '',
      deadline: '',
      assigneeId: 'none',
      targetReleaseId: 'none',
      rationale: '',
    },
  });

  useEffect(() => {
    if (!bug) return;
    form.reset({
      priority:
        bug.priority ?? bug.recommendedPriority ?? FixPlanRequestPriority.MEDIUM,
      priorityChangeReason: bug.fixPlan?.priorityChangeReason ?? '',
      deadline: toDateInputValue(bug.deadline),
      assigneeId: bug.assignee?.id ?? 'none',
      targetReleaseId: bug.targetRelease?.id ?? 'none',
      rationale: bug.fixPlan?.rationale ?? '',
    });
  }, [bug, form]);

  const watchedPriority = form.watch('priority');
  const priorityChanged = watchedPriority !== recommendedPriority;

  const developers = (membersQuery.data?.members ?? []).filter(
    (member) => member.role === 'DEVELOPER' && member.status === 'ACTIVE',
  );
  const plannedReleases = (releasesQuery.data?.items ?? []).filter(
    (release) => release.status === 'PLANNED',
  );

  const onSubmit = async (values: PlanFormValues) => {
    try {
      await planMutation.mutateAsync({
        bugId,
        data: {
          priority: values.priority,
          priorityChangeReason:
            values.priority !== recommendedPriority
              ? values.priorityChangeReason?.trim()
              : undefined,
          deadline: values.deadline
            ? new Date(`${values.deadline}T23:59:59`).toISOString()
            : undefined,
          assigneeId:
            values.assigneeId && values.assigneeId !== 'none'
              ? values.assigneeId
              : undefined,
          targetReleaseId:
            values.targetReleaseId && values.targetReleaseId !== 'none'
              ? values.targetReleaseId
              : undefined,
          rationale: values.rationale.trim(),
        },
      });
      toast.success('План исправления сохранён');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bugId) }),
        queryClient.invalidateQueries({
          queryKey: getGetBugHistoryQueryKey(bugId),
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
      toast.error(parseApiError(error).message || 'Не удалось сохранить план');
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

  const canPlan = !isArchived && role === 'TEAM_LEAD' && bug.status !== 'CLOSED';
  const ageDays = getDaysSince(bug.createdAt);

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
            <span className="text-foreground">Планирование</span>
          </nav>

          <div>
            <h1 className="text-2xl font-bold tracking-tight">Планирование</h1>
            <p className="text-sm text-muted-foreground">
              {bug.key} · {bug.title}
            </p>
          </div>
        </div>

        {!canPlan ? (
          <Alert className="items-center [&>svg]:translate-y-0">
            <Info className="size-4" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {isArchived
                  ? 'Проект в архиве — планирование недоступно.'
                  : bug.status === 'CLOSED'
                    ? 'Баг закрыт — планирование недоступно.'
                    : 'Планирование исправления доступно только тимлиду проекта.'}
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
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="space-y-4"
            >
              <Card className="gap-4 py-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    Приоритет и дедлайн
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>Рекомендация тестировщика:</span>
                    <Badge variant="secondary">
                      {BUG_PRIORITY_LABELS_RU[recommendedPriority]}
                    </Badge>
                  </div>

                  <div className="space-y-2">
                    <Label>Утверждённый приоритет *</Label>
                    <Controller
                      control={form.control}
                      name="priority"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {priorityValues.map((value) => (
                              <SelectItem key={value} value={value}>
                                {BUG_PRIORITY_LABELS_RU[value]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <p className="text-xs text-muted-foreground">
                      Причина обязательна, если приоритет отличается от
                      рекомендации.
                    </p>
                  </div>

                  {priorityChanged && (
                    <div className="space-y-2">
                      <Label htmlFor="priority-change-reason">
                        Причина изменения приоритета *
                      </Label>
                      <Input
                        id="priority-change-reason"
                        {...form.register('priorityChangeReason')}
                        placeholder="Почему приоритет отличается от рекомендации тестировщика?"
                      />
                      {form.formState.errors.priorityChangeReason && (
                        <p className="text-xs text-destructive">
                          {form.formState.errors.priorityChangeReason.message}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="plan-deadline">Дедлайн</Label>
                    <Input
                      id="plan-deadline"
                      type="date"
                      {...form.register('deadline')}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="gap-4 py-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    Ответственный и релиз
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>Разработчик</Label>
                    <Controller
                      control={form.control}
                      name="assigneeId"
                      render={({ field }) => (
                        <div className="space-y-2">
                          <label
                            className={cn(
                              'flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-sm transition-colors',
                              field.value === 'none'
                                ? 'border-primary bg-primary/5'
                                : 'hover:bg-muted/40',
                            )}
                          >
                            <span className="flex items-center gap-2.5">
                              <input
                                type="radio"
                                name="assigneeId"
                                value="none"
                                checked={field.value === 'none'}
                                onChange={() => field.onChange('none')}
                              />
                              <span>Не назначать</span>
                            </span>
                          </label>
                          {developers.map((member) => {
                            const uid = member.user?.id;
                            if (!uid) return null;
                            const selected = field.value === uid;
                            return (
                              <label
                                key={uid}
                                className={cn(
                                  'flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-sm transition-colors',
                                  selected
                                    ? 'border-primary bg-primary/5'
                                    : 'hover:bg-muted/40',
                                )}
                              >
                                <span className="flex items-center gap-2.5">
                                  <input
                                    type="radio"
                                    name="assigneeId"
                                    value={uid}
                                    checked={selected}
                                    onChange={() => field.onChange(uid)}
                                  />
                                  <span>
                                    <span className="block font-medium">
                                      {formatShortName(member.user)}
                                    </span>
                                    {member.user?.email && (
                                      <span className="block text-xs text-muted-foreground">
                                        {member.user.email}
                                      </span>
                                    )}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                          {developers.length === 0 && (
                            <p className="text-xs text-muted-foreground">
                              В проекте нет активных разработчиков.
                            </p>
                          )}
                        </div>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>План-релиз</Label>
                    <Controller
                      control={form.control}
                      name="targetReleaseId"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Без релиза" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Без релиза</SelectItem>
                            {plannedReleases.map((release) =>
                              release.id ? (
                                <SelectItem key={release.id} value={release.id}>
                                  {release.version} · Черновик
                                </SelectItem>
                              ) : null,
                            )}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <p className="text-xs text-muted-foreground">
                      Доступны только запланированные релизы (черновики).
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="gap-4 py-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    Основание планирования *
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Textarea
                    rows={3}
                    {...form.register('rationale')}
                    placeholder="Обоснуйте приоритет, срок и выбор исполнителя..."
                  />
                  {form.formState.errors.rationale && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.rationale.message}
                    </p>
                  )}
                </CardContent>
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Для нового или переоткрытого бага статус изменится на
                  «Спланирован».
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
                  <Button type="submit" disabled={planMutation.isPending}>
                    {planMutation.isPending
                      ? 'Сохранение...'
                      : 'Сохранить план'}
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
                    <span className="text-muted-foreground">Рекомендация</span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span
                        className={cn(
                          'size-2 rounded-full',
                          BUG_PRIORITY_DOT_CLASS[recommendedPriority],
                        )}
                      />
                      {BUG_PRIORITY_LABELS_RU[recommendedPriority]}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Компонент</span>
                    <span className="font-medium">
                      {bug.component?.name ?? 'Не указан'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Автор</span>
                    <span className="font-medium">
                      {formatShortName(bug.author)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Возраст</span>
                    <span className="font-medium">
                      {ageDays !== null ? `${ageDays} дн.` : '—'}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="gap-4 py-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    Проверьте перед сохранением
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted-foreground">
                    <li>Критичность для пользователей</li>
                    <li>Заявку и рекомендацию тестировщика</li>
                    <li>Влияние на целевой релиз</li>
                    <li>Загрузку разработчика и дедлайн</li>
                  </ul>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
