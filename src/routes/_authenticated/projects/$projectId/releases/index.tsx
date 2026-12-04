import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/releases/',
)({
  component: ReleasesPage,
});

function ReleasesPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Релизы</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Список релизов будет реализован на следующем шаге.
      </p>
    </div>
  );
}
