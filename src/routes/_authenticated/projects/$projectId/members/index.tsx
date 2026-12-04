import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/members/',
)({
  component: MembersPage,
});

function MembersPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Участники</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Управление участниками будет реализовано на следующем шаге.
      </p>
    </div>
  );
}
