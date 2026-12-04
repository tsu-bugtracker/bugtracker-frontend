import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authenticated/projects/$projectId/bugs/')({
  component: BugsPage,
});

function BugsPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Баги</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Список багов будет реализован на следующем шаге.
      </p>
    </div>
  );
}
