import type { ParsedApiError } from '@/lib/api-error';

function normalizedCode(error: ParsedApiError): string {
  return (error.code ?? '').toUpperCase();
}

export function isRateLimitError(error: ParsedApiError): boolean {
  if (error.status === 429) {
    return true;
  }

  const code = normalizedCode(error);
  if (
    code.includes('RATE_LIMIT') ||
    code.includes('TOO_MANY') ||
    code.includes('LIMIT_EXCEEDED')
  ) {
    return true;
  }

  return /слишком много|лимит|too many|rate limit/i.test(error.message);
}

export function isAlreadyVerifiedError(error: ParsedApiError): boolean {
  const code = normalizedCode(error);
  if (code.includes('ALREADY_VERIFIED')) {
    return true;
  }

  return /уже подтвержд|already verified/i.test(error.message);
}

export function isInvalidTokenError(error: ParsedApiError): boolean {
  if (![400, 404, 410].includes(error.status ?? 0)) {
    return false;
  }

  const code = normalizedCode(error);
  if (
    code.includes('TOKEN') ||
    code.includes('INVALID') ||
    code.includes('EXPIRED')
  ) {
    return true;
  }

  return /токен|ссылк|token|expired|invalid/i.test(error.message);
}
