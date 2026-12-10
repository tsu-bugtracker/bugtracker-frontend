import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { AlertCircle, ArrowLeft, Loader2, X } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import type {
  BugDetailsDto,
  BugSummaryDto,
  CreateBugLinkRequestLinkType,
  CreateBugRequestRecommendedPriority,
} from '@/api/generated/model';
import { getGetProjectDashboardQueryKey } from '@/api/generated/analytics/analytics';
import {
  getListProjectBugsQueryKey,
  useCreateBug,
  useLinkBugs,
  useListProjectBugs,
  useUploadAttachment,
} from '@/api/generated/bugs/bugs';
import {
  getGetMyTasksQueryKey,
  getGetProjectBacklogQueryKey,
} from '@/api/generated/planning/planning';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import {
  getListProjectsQueryKey,
  useGetProject,
  useListComponents,
  useListLabels,
} from '@/api/generated/projects/projects';
import {
  BugAttachmentsField,
  type PendingAttachmentItem,
} from '@/components/bugs/bug-attachments-field';
import { BugCreatedSuccess } from '@/components/bugs/bug-created-success';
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
import { formatShortDate, formatShortName } from '@/lib/bug-ui';
import {
  BUG_PRIORITY_LABELS_RU,
  BUG_STATUS_LABELS_RU,
  canCreateBug,
} from '@/lib/permissions';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/bugs/new',
)({
  component: NewBugPage,
});

const createBugSchema = z.object({
  title: z
    .string()
    .trim()
    .min(12, 'Укажите заголовок (от 12 символов)')
    .max(120, 'Заголовок не должен превышать 120 символов'),
  description: z.string().trim().min(1, 'Опишите проблему'),
  stepsToReproduce: z.string().trim().min(1, 'Добавьте хотя бы один шаг'),
  expectedResult: z.string().trim().min(1, 'Укажите ожидаемый результат'),
  actualResult: z.string().trim().min(1, 'Укажите фактический результат'),
  buildVersion: z.string().trim().min(1, 'Укажите сборку'),
  os: z.string().trim().min(1, 'Укажите ОС'),
  browser: z.string().trim().min(1, 'Укажите браузер'),
  recommendedPriority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
  componentId: z.string().optional(),
  labelsInput: z.string().optional(),
});

type CreateBugFormValues = z.infer<typeof createBugSchema>;

interface PendingLinkItem {
  bug: BugSummaryDto;
  linkType: CreateBugLinkRequestLinkType;
}

const PRIORITY_OPTIONS: ReadonlyArray<{
  value: CreateBugRequestRecommendedPriority;
  label: string;
}> = [
  { value: 'CRITICAL', label: BUG_PRIORITY_LABELS_RU.CRITICAL },
  { value: 'HIGH', label: BUG_PRIORITY_LABELS_RU.HIGH },
  { value: 'MEDIUM', label: BUG_PRIORITY_LABELS_RU.MEDIUM },
  { value: 'LOW', label: BUG_PRIORITY_LABELS_RU.LOW },
];

const LINK_TYPE_LABELS: Record<CreateBugLinkRequestLinkType, string> = {
  RELATES_TO: 'Связано',
  DUPLICATES: 'Дубликат',
  BLOCKS: 'Блокирует',
};

function NewBugPage() {
  const { projectId } = Route.useParams();
  const queryClient = useQueryClient();

  const projectQuery = useGetProject(projectId);
  const profileQuery = useGetCurrentProfile();
  const labelsQuery = useListLabels(projectId);
  const componentsQuery = useListComponents(projectId);

  const createBug = useCreateBug();
  const uploadAttachment = useUploadAttachment();
  const linkBugs = useLinkBugs();

  const [createdBug, setCreatedBug] = useState<BugDetailsDto | null>(null);
  const [attachments, setAttachments] = useState<PendingAttachmentItem[]>([]);
  const [pendingLinks, setPendingLinks] = useState<PendingLinkItem[]>([]);
  const [linkSearch, setLinkSearch] = useState('');
  const [debouncedLinkSearch, setDebouncedLinkSearch] = useState('');
  const [debouncedTitle, setDebouncedTitle] = useState('');
  const [dismissedSimilarIds, setDismissedSimilarIds] = useState<string[]>([]);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const form = useForm<CreateBugFormValues>({
    resolver: zodResolver(createBugSchema),
    defaultValues: {
      title: '',
      description: '',
      stepsToReproduce: '',
      expectedResult: '',
      actualResult: '',
      buildVersion: '',
      os: '',
      browser: '',
      recommendedPriority: 'HIGH',
      componentId: 'NONE',
      labelsInput: '',
    },
  });

  const titleValue = form.watch('title');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedTitle(titleValue.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [titleValue]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedLinkSearch(linkSearch.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [linkSearch]);

  const similarBugsQuery = useListProjectBugs(
    projectId,
    { search: debouncedTitle, size: 3 },
    { query: { enabled: debouncedTitle.length >= 5 } },
  );

  const linkSearchQuery = useListProjectBugs(
    projectId,
    { search: debouncedLinkSearch, size: 5 },
    { query: { enabled: debouncedLinkSearch.length >= 2 } },
  );

  const project = projectQuery.data;
  const projectName = project?.name ?? 'Проект';
  const myRole = project?.myRole;
  const isArchived = project?.status === 'ARCHIVED';
  const bugTrackingEnabled = project?.bugTrackingEnabled ?? true;
  const canCreate = canCreateBug(myRole) && bugTrackingEnabled && !isArchived;

  const existingLabels = labelsQuery.data ?? [];
  const existingComponents = componentsQuery.data ?? [];

  const similarBug = useMemo(() => {
    const items = similarBugsQuery.data?.items ?? [];
    return items.find(
      (item) =>
        item.id &&
        !dismissedSimilarIds.includes(item.id) &&
        !pendingLinks.some((link) => link.bug.id === item.id),
    );
  }, [dismissedSimilarIds, pendingLinks, similarBugsQuery.data?.items]);

  const addLink = (
    bug: BugSummaryDto,
    linkType: CreateBugLinkRequestLinkType,
  ) => {
    if (!bug.id) {
      return;
    }
    setPendingLinks((prev) => {
      if (prev.some((item) => item.bug.id === bug.id)) {
        return prev;
      }
      return [...prev, { bug, linkType }];
    });
    setLinkSearch('');
    setDebouncedLinkSearch('');
  };

  const removeLink = (bugId?: string) => {
    if (!bugId) {
      return;
    }
    setPendingLinks((prev) => prev.filter((item) => item.bug.id !== bugId));
  };

  const handleAddStep = () => {
    const current = form.getValues('stepsToReproduce');
    const lines = current
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const nextNumber = lines.length + 1;
    const prefix = current.trim().length > 0 ? `${current.trimEnd()}\n` : '';
    form.setValue('stepsToReproduce', `${prefix}${nextNumber}. `, {
      shouldDirty: true,
    });
  };

  const handleAppendExistingLabel = (labelName?: string) => {
    if (!labelName) {
      return;
    }
    const raw = form.getValues('labelsInput') ?? '';
    const existingTokens = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const normalized = labelName.replace(/^#/, '');
    if (
      existingTokens.some(
        (token) =>
          token.replace(/^#/, '').toLowerCase() === normalized.toLowerCase(),
      )
    ) {
      return;
    }
    form.setValue(
      'labelsInput',
      [...existingTokens, `#${normalized}`].join(', '),
      { shouldDirty: true },
    );
  };

  const resetAll = () => {
    form.reset();
    setCreatedBug(null);
    setAttachments([]);
    setPendingLinks([]);
    setLinkSearch('');
    setDebouncedLinkSearch('');
    setDismissedSimilarIds([]);
    setSubmitAttempted(false);
    createBug.reset();
  };

  const hasInvalidFiles = attachments.some((item) => item.error !== null);
  const errorCount = Object.keys(form.formState.errors).length;
  const apiError = createBug.error ? parseApiError(createBug.error) : null;
  const isSubmitting =
    createBug.isPending || uploadAttachment.isPending || linkBugs.isPending;

  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitAttempted(true);
    if (hasInvalidFiles) {
      return;
    }

    const labelTokens = (values.labelsInput ?? '')
      .split(',')
      .map((token) => token.trim().replace(/^#/, ''))
      .filter(Boolean);

    const labelIds: string[] = [];
    const newLabels: string[] = [];

    for (const token of labelTokens) {
      const match = existingLabels.find(
        (item) => item.name?.toLowerCase() === token.toLowerCase(),
      );
      if (match?.id) {
        labelIds.push(match.id);
      } else {
        newLabels.push(token);
      }
    }

    const environment = `Сборка: ${values.buildVersion} · ОС: ${values.os} · Браузер: ${values.browser}`;

    try {
      const created = await createBug.mutateAsync({
        projectId,
        data: {
          title: values.title,
          description: values.description,
          stepsToReproduce: values.stepsToReproduce,
          expectedResult: values.expectedResult,
          actualResult: values.actualResult,
          environment,
          recommendedPriority: values.recommendedPriority,
          componentId:
            values.componentId && values.componentId !== 'NONE'
              ? values.componentId
              : undefined,
          labelIds: labelIds.length > 0 ? labelIds : undefined,
          newLabels: newLabels.length > 0 ? newLabels : undefined,
        },
      });

      if (created.id) {
        const validFiles = attachments.filter((item) => item.error === null);
        for (const item of validFiles) {
          await uploadAttachment.mutateAsync({
            bugId: created.id,
            data: { file: item.file },
          });
        }

        for (const link of pendingLinks) {
          if (link.bug.id) {
            await linkBugs.mutateAsync({
              bugId: created.id,
              data: {
                targetBugId: link.bug.id,
                linkType: link.linkType,
              },
            });
          }
        }
      }

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListProjectBugsQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetProjectDashboardQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetProjectBacklogQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetMyTasksQueryKey({ projectId }),
        }),
        queryClient.invalidateQueries({
          queryKey: getListProjectsQueryKey(),
        }),
      ]);

      toast.success(`${created.key ?? 'Баг'} создан`);
      setCreatedBug(created);
    } catch {
      // Error is rendered via apiError.
    }
  });

  if (createdBug) {
    return (
      <BugCreatedSuccess
        projectId={projectId}
        projectName={projectName}
        bug={createdBug}
        onCreateAnother={resetAll}
      />
    );
  }

  if (projectQuery.isPending || profileQuery.isPending) {
    return (
      <div className="p-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-4 w-64" />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardContent className="space-y-4 p-6">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-28 w-full" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-4 p-6">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-24 w-full" />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (!canCreate) {
    return (
      <div className="p-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          <Card>
            <CardContent className="space-y-4 p-6">
              <h1 className="text-lg font-semibold">
                Создание бага недоступно
              </h1>
              <p className="text-sm text-muted-foreground">
                Регистрировать новые дефекты может только тестировщик в активном
                проекте с подключённой командой.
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

  return (
    <div className="p-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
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
            <span>Новый баг</span>
          </nav>

          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Новый баг
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {projectName} · автор {formatShortName(profileQuery.data)} ·{' '}
            {formatShortDate(new Date().toISOString())}
          </p>
        </header>

        <form
          noValidate
          onSubmit={(e) => {
            setSubmitAttempted(true);
            void onSubmit(e);
          }}
          className="space-y-6"
        >
          {errorCount > 0 && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <p className="font-semibold">
                Проверьте обязательные поля · {errorCount}
              </p>
              <p className="mt-0.5 text-xs text-red-600">
                Заполните поля, отмеченные красным, и отправьте форму снова.
              </p>
            </div>
          )}

          {apiError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {apiError.message}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Содержание дефекта
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="bug-title">
                      Заголовок <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="bug-title"
                      placeholder="Например: кнопка «Оплатить» не реагирует"
                      aria-invalid={Boolean(form.formState.errors.title)}
                      {...form.register('title')}
                    />
                    {form.formState.errors.title ? (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.title.message}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Кратко: что сломалось и где. 12–120 символов.
                      </p>
                    )}
                  </div>

                  {similarBug && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-800">
                          <AlertCircle className="size-4 shrink-0" />
                          Найден похожий баг
                        </p>
                        {similarBug.status && (
                          <Badge variant="outline" className="bg-card">
                            {BUG_STATUS_LABELS_RU[similarBug.status]}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-amber-900/90">
                        {similarBug.key} «{similarBug.title}». Проверьте его
                        перед созданием записи: возможно, это дубликат.
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {similarBug.id && (
                          <Button
                            asChild
                            type="button"
                            variant="link"
                            size="sm"
                            className="h-auto px-1 py-0 text-xs text-primary"
                          >
                            <Link
                              to="/projects/$projectId/bugs/$bugId"
                              params={{ projectId, bugId: similarBug.id }}
                              target="_blank"
                            >
                              Открыть {similarBug.key}
                            </Link>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => addLink(similarBug, 'RELATES_TO')}
                        >
                          Связать с {similarBug.key}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => addLink(similarBug, 'DUPLICATES')}
                        >
                          Сохранить как дубликат
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (similarBug.id) {
                              setDismissedSimilarIds((prev) => [
                                ...prev,
                                similarBug.id as string,
                              ]);
                            }
                          }}
                        >
                          Игнорировать
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="bug-description">
                      Описание <span className="text-red-500">*</span>
                    </Label>
                    <Textarea
                      id="bug-description"
                      rows={3}
                      placeholder="Опишите, что происходит и при каких условиях"
                      aria-invalid={Boolean(form.formState.errors.description)}
                      {...form.register('description')}
                    />
                    {form.formState.errors.description ? (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.description.message}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Что происходит и при каких условиях.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bug-steps">
                      Шаги воспроизведения{' '}
                      <span className="text-red-500">*</span>
                    </Label>
                    <Textarea
                      id="bug-steps"
                      rows={4}
                      placeholder={'1. ...\n2. ...\n3. ...'}
                      aria-invalid={Boolean(
                        form.formState.errors.stepsToReproduce,
                      )}
                      {...form.register('stepsToReproduce')}
                    />
                    {form.formState.errors.stepsToReproduce && (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.stepsToReproduce.message}
                      </p>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddStep}
                    >
                      Добавить шаг
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bug-expected">
                      Ожидаемый результат{' '}
                      <span className="text-red-500">*</span>
                    </Label>
                    <Textarea
                      id="bug-expected"
                      rows={2}
                      placeholder="Что должно произойти в корректном сценарии"
                      aria-invalid={Boolean(
                        form.formState.errors.expectedResult,
                      )}
                      {...form.register('expectedResult')}
                    />
                    {form.formState.errors.expectedResult && (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.expectedResult.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bug-actual">
                      Фактический результат{' '}
                      <span className="text-red-500">*</span>
                    </Label>
                    <Textarea
                      id="bug-actual"
                      rows={2}
                      placeholder="Что происходит на самом деле"
                      aria-invalid={Boolean(form.formState.errors.actualResult)}
                      {...form.register('actualResult')}
                    />
                    {form.formState.errors.actualResult && (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.actualResult.message}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Окружение</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="bug-build">
                        Сборка / версия <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        id="bug-build"
                        placeholder="Например: build-47"
                        aria-invalid={Boolean(
                          form.formState.errors.buildVersion,
                        )}
                        {...form.register('buildVersion')}
                      />
                      {form.formState.errors.buildVersion && (
                        <p className="text-xs text-destructive">
                          {form.formState.errors.buildVersion.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bug-os">
                        ОС <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        id="bug-os"
                        placeholder="Например: Windows 11"
                        aria-invalid={Boolean(form.formState.errors.os)}
                        {...form.register('os')}
                      />
                      {form.formState.errors.os && (
                        <p className="text-xs text-destructive">
                          {form.formState.errors.os.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bug-browser">
                        Браузер <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        id="bug-browser"
                        placeholder="Например: Chrome 121"
                        aria-invalid={Boolean(form.formState.errors.browser)}
                        {...form.register('browser')}
                      />
                      {form.formState.errors.browser && (
                        <p className="text-xs text-destructive">
                          {form.formState.errors.browser.message}
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Доказательства дефекта
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <BugAttachmentsField
                    items={attachments}
                    onChange={setAttachments}
                    submitAttempted={submitAttempted}
                  />
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Приоритет и оценка
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Label htmlFor="bug-priority">
                    Рекомендованный приоритет{' '}
                    <span className="text-red-500">*</span>
                  </Label>
                  <Controller
                    control={form.control}
                    name="recommendedPriority"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger id="bug-priority" className="w-full">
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
                    )}
                  />
                  <p className="text-xs text-muted-foreground">
                    Критический / Высокий / Средний / Низкий
                  </p>
                  <p className="pt-1 text-xs text-muted-foreground">
                    Приоритет тестировщика — рекомендация. Утверждает тимлид.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Организация</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="bug-labels">Метки</Label>
                    <Input
                      id="bug-labels"
                      placeholder="#ui, #checkout"
                      {...form.register('labelsInput')}
                    />
                    <p className="text-xs text-muted-foreground">
                      Через запятую: #api, #checkout
                    </p>
                    {existingLabels.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {existingLabels.slice(0, 8).map((label) => (
                          <button
                            key={label.id ?? label.name}
                            type="button"
                            className="rounded-md border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            onClick={() =>
                              handleAppendExistingLabel(label.name)
                            }
                          >
                            #{label.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bug-component">Компонент</Label>
                    <Controller
                      control={form.control}
                      name="componentId"
                      render={({ field }) => (
                        <Select
                          value={field.value ?? 'NONE'}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger id="bug-component" className="w-full">
                            <SelectValue placeholder="Не выбран" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="NONE">Не выбран</SelectItem>
                            {existingComponents.map((component) =>
                              component.id ? (
                                <SelectItem
                                  key={component.id}
                                  value={component.id}
                                >
                                  {component.name}
                                </SelectItem>
                              ) : null,
                            )}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Связанные баги</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Input
                    value={linkSearch}
                    onChange={(e) => setLinkSearch(e.target.value)}
                    placeholder="Найти по ID или заголовку"
                  />
                  <p className="text-xs text-muted-foreground">
                    Начните вводить ID — найдём связанные баги.
                  </p>

                  {debouncedLinkSearch.length >= 2 &&
                    (linkSearchQuery.data?.items ?? []).length > 0 && (
                      <div className="divide-y rounded-lg border bg-card">
                        {(linkSearchQuery.data?.items ?? []).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/50"
                            onClick={() => addLink(item, 'RELATES_TO')}
                          >
                            <span className="truncate font-medium">
                              <span className="text-primary">{item.key}</span> ·{' '}
                              {item.title}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                  {pendingLinks.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {pendingLinks.map((item) => (
                        <div
                          key={item.bug.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate font-medium">
                            {item.bug.key} · {LINK_TYPE_LABELS[item.linkType]}
                          </span>
                          <button
                            type="button"
                            aria-label={`Убрать связь с ${item.bug.key}`}
                            className="text-muted-foreground hover:text-foreground"
                            onClick={() => removeLink(item.bug.id)}
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="flex flex-col-reverse items-start justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">
            <p className="text-xs text-muted-foreground">
              ID будет присвоен после сохранения. Поля со * обязательны.
            </p>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <Button asChild type="button" variant="outline">
                <Link to="/projects/$projectId/bugs" params={{ projectId }}>
                  Отмена
                </Link>
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="size-4 animate-spin" />}
                Создать баг
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
