import { createFileRoute } from '@tanstack/react-router';
import { ProjectWizardStep1 } from '@/components/projects/project-wizard-step1';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface NewProjectSearch {
  projectId?: string;
  step?: number;
}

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

  const isStep2 = Boolean(projectId);
  const currentStep = isStep2 ? 2 : 1;
  const stepLabel = isStep2 ? 'Участники и роли' : 'Данные проекта';

  return (
    <div className="p-6">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <header className="flex flex-col gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Рабочее пространство
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Новый проект
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Шаг {currentStep} из 2 · {stepLabel}
            </p>
          </div>

          <ol
            className="flex flex-wrap items-center gap-2"
            aria-label="Шаги создания проекта"
          >
            <li>
              <span
                aria-current={currentStep === 1 ? 'step' : undefined}
                className={cn(
                  'inline-flex items-center rounded-full border px-3 py-1 text-sm',
                  currentStep === 1
                    ? 'border-blue-200 bg-blue-50 font-medium text-blue-700'
                    : 'border-border bg-muted/50 text-muted-foreground',
                )}
              >
                1 · Данные проекта
              </span>
            </li>
            <li>
              <span
                aria-current={currentStep === 2 ? 'step' : undefined}
                className={cn(
                  'inline-flex items-center rounded-full border px-3 py-1 text-sm',
                  currentStep === 2
                    ? 'border-blue-200 bg-blue-50 font-medium text-blue-700'
                    : 'border-border bg-muted/50 text-muted-foreground',
                )}
              >
                2 · Участники и роли
              </span>
            </li>
          </ol>
        </header>

        {projectId ? (
          <Card>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Шаг 2: Участники и роли (projectId: {projectId})
              </p>
            </CardContent>
          </Card>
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
