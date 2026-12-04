import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authenticated/admin/')({
  component: AdminPage,
});

function AdminPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        Администрирование
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Панель администратора будет реализована на следующем шаге.
      </p>
    </div>
  );
}
