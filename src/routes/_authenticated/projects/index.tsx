import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authenticated/projects/')({
  component: ProjectsPage,
});

function ProjectsPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Проекты</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Список проектов будет реализован на следующем шаге.
        </p>
      </div>
    </main>
  );
}
