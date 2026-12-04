import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/settings/',
)({
  component: ProjectSettingsPage,
});

function ProjectSettingsPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Настройки</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Настройки проекта будут реализованы на следующем шаге.
      </p>
    </div>
  );
}
