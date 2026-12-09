import { QueryClient } from '@tanstack/react-query';
import { parseApiError } from '@/lib/api-error';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) => {
        if (failureCount >= 1) {
          return false;
        }
        const { status } = parseApiError(error);
        // Do not retry 4xx client errors (400, 401, 403, 404, 422, etc.)
        if (status !== undefined && status >= 400 && status < 500) {
          return false;
        }
        return true;
      },
      refetchOnWindowFocus: false,
    },
  },
});
