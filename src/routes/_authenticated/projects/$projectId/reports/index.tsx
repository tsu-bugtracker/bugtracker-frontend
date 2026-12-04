import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/reports/',
)({
  component: ReportsPage,
});

function ReportsPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Отчёты</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Отчёты по проекту будут реализованы на следующем шаге.
      </p>
    </div>
  );
}
