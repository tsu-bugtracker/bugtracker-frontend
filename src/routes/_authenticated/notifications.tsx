import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authenticated/notifications')({
  component: NotificationsPage,
});

function NotificationsPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Уведомления</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Лента уведомлений будет реализована на следующем шаге.
      </p>
    </div>
  );
}
