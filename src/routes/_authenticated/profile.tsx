import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authenticated/profile')({
  component: ProfilePage,
});

function ProfilePage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Профиль</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Страница профиля будет реализована на следующем шаге.
      </p>
    </div>
  );
}
