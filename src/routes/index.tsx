import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useAuthStore } from '@/store/auth-store';

export const Route = createFileRoute('/')({
  component: IndexPage,
});

function IndexPage() {
  const accessToken = useAuthStore((s) => s.accessToken);

  return accessToken ? (
    <Navigate to="/projects" replace />
  ) : (
    <Navigate to="/login" replace />
  );
}
