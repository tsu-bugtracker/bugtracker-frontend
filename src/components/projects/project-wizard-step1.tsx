import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@tanstack/react-router';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useCreateProject } from '@/api/generated/projects/projects';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';

const projectStep1Schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите название проекта')
    .max(150, 'Название должно содержать не более 150 символов'),
  description: z.string(),
  techStack: z
    .string()
    .trim()
    .max(500, 'Стек должен содержать не более 500 символов'),
  gitRepositoryUrl: z
    .string()
    .trim()
    .refine(
      (value) => value.length === 0 || z.url().safeParse(value).success,
      'Введите корректный URL',
    ),
  startDate: z.string(),
  endDate: z.string(),
});

type ProjectStep1FormValues = z.infer<typeof projectStep1Schema>;

interface ProjectWizardStep1Props {
  onCreated: (projectId: string) => void;
}

const REPOSITORY_CODE_PATTERN = /GIT|REPO(SITORY)?|VCS/;
const REPOSITORY_PROBLEM_PATTERN =
  /ACCESS|DENIED|FORBIDDEN|UNREACHABLE|UNAVAILABLE|NOT_FOUND|INVALID|CLONE|AUTH/;

function isProjectNameConflict(error: ParsedApiError): boolean {
  if (error.status === 409) {
    return true;
  }

  const code = (error.code ?? '').toUpperCase();
  if (
    /PROJECT.*NAME|NAME.*PROJECT|PROJECT.*EXIST|NAME.*EXIST|DUPLICATE/.test(code)
  ) {
    return true;
  }

  const messages = [
    error.message,
    ...(error.details ?? []).map((detail) => detail.message ?? ''),
  ];

  return messages.some(
    (message) =>
      /назван/i.test(message) && /(существу|занят|уже|дубли)/i.test(message),
  );
}

function isGitRepositoryAccessError(error: ParsedApiError): boolean {
  const code = (error.code ?? '').toUpperCase();
  if (
    REPOSITORY_CODE_PATTERN.test(code) &&
    REPOSITORY_PROBLEM_PATTERN.test(code)
  ) {
    return true;
  }

  const details = error.details ?? [];
  if (
    details.some((detail) => /git|repository/i.test(detail.field ?? ''))
  ) {
    return true;
  }

  const messages = [
    error.message,
    ...details.map((detail) => detail.message ?? ''),
  ];

  return messages.some(
    (message) =>
      /(репозитор|git)/i.test(message) &&
      /(доступ|подтверд|не удалось|не найден|недоступ|приватн|клон)/i.test(
        message,
      ),
  );
}

export function ProjectWizardStep1({ onCreated }: ProjectWizardStep1Props) {
  const createProject = useCreateProject();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<ProjectStep1FormValues>({
    resolver: zodResolver(projectStep1Schema),
    defaultValues: {
      name: '',
      description: '',
      techStack: '',
      gitRepositoryUrl: '',
      startDate: '',
      endDate: '',
    },
  });

  const isPending = createProject.isPending;

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    createProject.reset();

    try {
      const created = await createProject.mutateAsync({
        data: {
          name: values.name.trim(),
          description: values.description.trim() || undefined,
          techStack: values.techStack.trim() || undefined,
          gitRepositoryUrl: values.gitRepositoryUrl.trim() || undefined,
          startDate: values.startDate || undefined,
          endDate: values.endDate || undefined,
        },
      });

      if (!created.id) {
        setServerError(
          'Сервер не вернул идентификатор проекта. Обновите страницу и попробуйте снова.',
        );
        return;
      }

      onCreated(created.id);
    } catch (error) {
      const parsed = parseApiError(error);

      if (isProjectNameConflict(parsed)) {
        form.setError('name', {
          message: 'Проект с таким названием уже есть',
        });
        form.setFocus('name');
        return;
      }

      if (isGitRepositoryAccessError(parsed)) {
        form.setError('gitRepositoryUrl', {
          message:
            'Не удалось подтвердить доступ к репозиторию. Можно оставить пустым и подключить позже.',
        });
        form.setFocus('gitRepositoryUrl');
        return;
      }

      setServerError(parsed.message);
    }
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        Проект будет создан как черновик. Вам автоматически присвоят роль
        Тимлида — активировать проект можно на шаге 2, когда в команде появится
        активный тестировщик.
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Данные проекта</CardTitle>
        </CardHeader>

        <CardContent>
          {serverError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {serverError}
            </div>
          )}

          <form noValidate onSubmit={onSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="project-name">Название проекта *</Label>
              <Input
                id="project-name"
                placeholder="Например, Bugtracker"
                aria-invalid={Boolean(form.formState.errors.name)}
                {...form.register('name')}
              />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-description">Краткое описание</Label>
              <Textarea
                id="project-description"
                placeholder="О чём проект и какую задачу он решает"
                rows={3}
                {...form.register('description')}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-tech-stack">Стек</Label>
              <Input
                id="project-tech-stack"
                placeholder="React, Spring Boot, PostgreSQL"
                aria-invalid={Boolean(form.formState.errors.techStack)}
                {...form.register('techStack')}
              />
              {form.formState.errors.techStack && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.techStack.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-git-repository">Git-репозиторий</Label>
              <Input
                id="project-git-repository"
                type="url"
                placeholder="https://github.com/company/project"
                aria-invalid={Boolean(
                  form.formState.errors.gitRepositoryUrl,
                )}
                {...form.register('gitRepositoryUrl')}
              />
              {form.formState.errors.gitRepositoryUrl && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.gitRepositoryUrl.message}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="project-start-date">Начало проекта</Label>
                <Input
                  id="project-start-date"
                  type="date"
                  {...form.register('startDate')}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="project-end-date">Завершение проекта</Label>
                <Input
                  id="project-end-date"
                  type="date"
                  {...form.register('endDate')}
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
              <Button asChild variant="outline">
                <Link to="/projects">Отмена</Link>
              </Button>

              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="size-4 animate-spin" />}
                Далее
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
