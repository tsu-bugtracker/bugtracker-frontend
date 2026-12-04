import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authenticated/projects/new')({
  component: NewProjectPage,
});

function NewProjectPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Создать проект</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Форма создания проекта будет реализована на следующем шаге.
      </p>
    </div>
  );
}
