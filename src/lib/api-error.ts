import axios from 'axios';
import type { ErrorDetail, ErrorResponse } from '@/api/generated/model';

export interface ParsedApiError {
  status?: number;
  code?: string;
  message: string;
  details?: ErrorDetail[];
  isNetworkOrServerError: boolean;
}

const DEFAULT_MESSAGE = 'Не удалось выполнить запрос. Попробуйте ещё раз.';
const NETWORK_MESSAGE = 'Сервис временно недоступен. Попробуйте позже';

/**
 * Normalizes Axios/API errors into a predictable shape for UI rendering.
 */
export function parseApiError(error: unknown): ParsedApiError {
  if (axios.isAxiosError<ErrorResponse>(error)) {
    const response = error.response;
    const body =
      response?.data && typeof response.data === 'object'
        ? response.data
        : undefined;

    const status =
      typeof body?.status === 'number' ? body.status : response?.status;
    const isNetworkError = !response;
    const isServerError = status !== undefined && status >= 500;
    const bodyMessage =
      typeof body?.message === 'string' ? body.message.trim() : '';
    const code = typeof body?.code === 'string' ? body.code : undefined;
    const details = Array.isArray(body?.details) ? body.details : undefined;

    return {
      status,
      code,
      message:
        bodyMessage ||
        (isNetworkError
          ? NETWORK_MESSAGE
          : error.message || DEFAULT_MESSAGE),
      details,
      isNetworkOrServerError: isNetworkError || isServerError,
    };
  }

  if (error instanceof Error && error.message) {
    return {
      message: error.message,
      isNetworkOrServerError: false,
    };
  }

  return {
    message: DEFAULT_MESSAGE,
    isNetworkOrServerError: false,
  };
}
