import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Loader2 } from 'lucide-react';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import { useGetProject } from '@/api/generated/projects/projects';
import { ProjectWizardStep1 } from '@/components/projects/project-wizard-step1';
import { ProjectWizardStep2 } from '@/components/projects/project-wizard-step2';
import { ProjectWizardSuccess } from '@/components/projects/project-wizard-success';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface NewProjectSearch {
  projectId?: string;
  step?: number;
}

const TOTAL_STEPS = 2;

const WIZARD_STEPS = ['1 · Данные проекта', '2 · Участники и роли'] as const;

function normalizeStep(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') {
    return undefined;
  }

  const numeric = typeof value === 'number' ? value : Number(value);

  return numeric === 1 || numeric === 2 ? numeric : undefined;
}

export const Route = createFileRoute('/_authenticated/projects/new')({
  validateSearch: (search: Record<string, unknown>): NewProjectSearch => ({
    projectId:
      typeof search.projectId === 'string' && search.projectId.length > 0
        ? search.projectId
        : undefined,
    step: normalizeStep(search.step),
  }),
  component: NewProjectPage,
});

function NewProjectPage() {
  const { projectId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: profile } = useGetCurrentProfile();
  const [isCompleted, setIsCompleted] = useState(false);

  if (!projectId && profile?.canCreateProjects === false) {
    return (
      <div className="p-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          <Card>
            <CardContent className="space-y-4 p-6">
              <h1 className="text-lg font-semibold">
                Создание проектов недоступно
              </h1>
              <p className="text-sm text-muted-foreground">
                Дождитесь приглашения в проект или обратитесь к администратору
                для получения права создания проектов.
              </p>
              <Button asChild variant="outline" size="sm">
                <Link to="/projects">К моим проектам</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const isSuccess = Boolean(projectId) && isCompleted;
  const currentStep = projectId ? 2 : 1;
  const stepCaption = projectId
    ? `Шаг 2 из ${TOTAL_STEPS} · Участники и роли`
    : `Шаг 1 из ${TOTAL_STEPS} · Данные проекта`;

  return (
    <div
      className={cn(
        'p-6',
        isSuccess &&
          'flex min-h-[calc(100vh-3.5rem)] items-center justify-center',
      )}
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        {!isSuccess && (
          <header className="flex flex-col gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Рабочее пространство
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                Новый проект
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {stepCaption}
              </p>
            </div>

            <ol
              className="flex flex-wrap items-center gap-2"
              aria-label="Шаги создания проекта"
            >
              {WIZARD_STEPS.map((label, index) => {
                const stepNumber = index + 1;

                return (
                  <li key={label}>
                    <span
                      aria-current={
                        currentStep === stepNumber ? 'step' : undefined
                      }
                      className={cn(
                        'inline-flex items-center rounded-full border px-3 py-1 text-sm',
                        currentStep === stepNumber
                          ? 'border-blue-200 bg-blue-50 font-medium text-blue-700'
                          : stepNumber < currentStep
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-border bg-muted/50 text-muted-foreground',
                      )}
                    >
                      {label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </header>
        )}

        {projectId && isSuccess ? (
          <ProjectWizardSuccessStep projectId={projectId} />
        ) : projectId ? (
          <ProjectWizardStep2
            projectId={projectId}
            onFinished={() => setIsCompleted(true)}
          />
        ) : (
          <ProjectWizardStep1
            onCreated={(id) =>
              navigate({
                search: { projectId: id, step: 2 },
                replace: true,
              })
            }
          />
        )}
      </div>
    </div>
  );
}

function ProjectWizardSuccessStep({ projectId }: { projectId: string }) {
  const projectQuery = useGetProject(projectId);

  if (projectQuery.isPending) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Загружаем проект…
        </CardContent>
      </Card>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="max-w-md text-sm text-muted-foreground">
            Не удалось загрузить данные проекта. Проект уже создан — откройте
            его из списка проектов.
          </p>

          <Button asChild variant="outline">
            <Link to="/projects">К списку проектов</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return <ProjectWizardSuccess project={projectQuery.data} />;
}
