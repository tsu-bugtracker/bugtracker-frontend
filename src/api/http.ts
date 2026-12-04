import axios, { type AxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/store/auth-store';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'https://api.bugtracker.orexi4.ru';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

interface RetryableRequestConfig extends AxiosRequestConfig {
  _retry?: boolean;
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const { refreshToken, setTokens, clearAuth } = useAuthStore.getState();
  if (!refreshToken) {
    clearAuth();
    return null;
  }

  try {
    const response = await axios.post<{
      accessToken?: string;
      refreshToken?: string;
    }>(`${API_BASE_URL}/api/v1/auth/refresh`, { refreshToken });

    const nextAccess = response.data.accessToken;
    const nextRefresh = response.data.refreshToken ?? refreshToken;

    if (!nextAccess) {
      clearAuth();
      return null;
    }

    setTokens(nextAccess, nextRefresh);
    return nextAccess;
  } catch {
    clearAuth();
    return null;
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || !error.config) {
      return Promise.reject(error);
    }

    const originalRequest = error.config as RetryableRequestConfig;
    const isAuthEndpoint = originalRequest.url?.includes('/api/v1/auth/');

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      originalRequest._retry = true;
      refreshPromise ??= refreshAccessToken().finally(() => {
        refreshPromise = null;
      });

      const nextToken = await refreshPromise;
      if (nextToken) {
        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${nextToken}`,
        };
        return apiClient(originalRequest);
      }
    }

    return Promise.reject(error);
  },
);

export const customInstance = <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig,
): Promise<T> => {
  const controller = new AbortController();
  const promise = apiClient({
    ...config,
    ...options,
    signal: options?.signal ?? config.signal ?? controller.signal,
  }).then(({ data }) => data as T);

  return promise;
};

export type ErrorType<Error> = import('axios').AxiosError<Error>;
export type BodyType<BodyData> = BodyData;
