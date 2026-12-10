import { useEffect } from 'react';
import {
  createFileRoute,
  Navigate,
  Outlet,
  useParams,
} from '@tanstack/react-router';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import { AppShell } from '@/components/layout/app-shell';
import { Skeleton } from '@/components/ui/skeleton';
import { useRealtimeNotifications } from '@/hooks/use-realtime-notifications';
import { useAuthStore } from '@/store/auth-store';

export const Route = createFileRoute('/_authenticated')({
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const params = useParams({ strict: false }) as { projectId?: string };
  const projectId = params.projectId;
  const {
    data: profile,
    isPending,
    isError,
  } = useGetCurrentProfile({
    query: { enabled: Boolean(accessToken) },
  });

  useRealtimeNotifications(profile ? projectId : undefined);

  useEffect(() => {
    if (isError) {
      clearAuth();
    }
  }, [isError, clearAuth]);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      </div>
    );
  }

  if (isError) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AppShell profile={profile} projectId={projectId}>
      <Outlet />
    </AppShell>
  );
}
