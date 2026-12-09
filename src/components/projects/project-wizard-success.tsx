import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { CheckCircle2 } from 'lucide-react';
import type { ProjectDetailsDto } from '@/api/generated/model';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface ProjectWizardSuccessProps {
  project: ProjectDetailsDto;
}

interface SummaryRowProps {
  label: string;
  children: ReactNode;
}

function SummaryRow({ label, children }: SummaryRowProps) {
  return (
    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium break-all sm:text-right">
        {children}
      </dd>
    </div>
  );
}

export function ProjectWizardSuccess({ project }: ProjectWizardSuccessProps) {
  const projectId = project.id;
  const membersCount = project.membersCount ?? 1;

  return (
    <Card className="mx-auto w-full max-w-2xl gap-8 px-6 py-10">
      <CardContent className="flex flex-col items-center gap-8 px-0">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="size-10" />
          </span>

          <div className="space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight">
              Проект создан
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              Проект «{project.name ?? 'Без названия'}» активирован — команда
              готова к работе.
            </p>
          </div>
        </div>

        <dl className="w-full divide-y rounded-lg border bg-muted/30 px-4">
          <SummaryRow label="Проект">
            {project.name ?? 'Без названия'}
          </SummaryRow>

          <SummaryRow label="Ваша роль">Тимлид</SummaryRow>

          <SummaryRow label="Команда">{membersCount}</SummaryRow>

          <SummaryRow label="Репозиторий">
            <span className="break-all">
              {project.gitIntegration?.repositoryUrl ?? 'Не подключён'}
            </span>
          </SummaryRow>

          <SummaryRow label="Статус">
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <span className="size-2 rounded-full bg-emerald-500" />
              Активен
            </span>
          </SummaryRow>
        </dl>

        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
          {projectId ? (
            <>
              <Button asChild>
                <Link
                  to="/projects/$projectId/bugs"
                  params={{ projectId }}
                >
                  Перейти в бэклог
                </Link>
              </Button>

              <Button asChild variant="outline">
                <Link
                  to="/projects/$projectId/members"
                  params={{ projectId }}
                >
                  Настроить команду
                </Link>
              </Button>
            </>
          ) : (
            <>
              <Button disabled>Перейти в бэклог</Button>
              <Button variant="outline" disabled>
                Настроить команду
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
