import { createFileRoute } from '@tanstack/react-router';
import { RefreshCw } from 'lucide-react';
import { useHealth } from '@/api/generated/health/health';
import { API_BASE_URL } from '@/api/http';
import { Button } from '@/components/ui/button';

export const Route = createFileRoute('/')({
  component: HomePage,
});

function HomePage() {
  const { data, isPending, isError, refetch, isFetching } = useHealth();

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">
          TSU Bug Tracker
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          React 19 · Vite 8 · Tailwind CSS v4 · shadcn/ui · Orval · TanStack
        </p>

        <div className="mt-6 rounded-lg border bg-muted/40 p-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <span className="font-medium">Backend API</span>
            <span className="font-mono text-xs text-muted-foreground">
              {API_BASE_URL}
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between gap-4">
            <span className="text-muted-foreground">Health status</span>
            {isPending ? (
              <span className="text-muted-foreground">Checking...</span>
            ) : isError ? (
              <span className="font-medium text-destructive">Unavailable</span>
            ) : (
              <span className="font-medium text-emerald-600">
                {String(data?.status ?? 'UP')}
              </span>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={isFetching ? 'animate-spin' : undefined} />
            Check API
          </Button>
        </div>
      </div>
    </main>
  );
}
