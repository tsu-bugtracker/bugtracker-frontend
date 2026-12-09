import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useResendVerification,
  useVerifyEmail,
} from '@/api/generated/auth/auth';
import { AuthCardLayout } from '@/components/auth/auth-card-layout';
import { EmailLimitAlert } from '@/components/auth/email-limit-alert';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  formatCountdown,
  RESEND_COOLDOWN_SECONDS,
  useCountdown,
} from '@/hooks/use-countdown';
import { parseApiError } from '@/lib/api-error';
import {
  isAlreadyVerifiedError,
  isRateLimitError,
} from '@/lib/auth-errors';

interface VerifyEmailSearch {
  token?: string;
  email?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const Route = createFileRoute('/verify-email')({
  validateSearch: (search: Record<string, unknown>): VerifyEmailSearch => ({
    token: typeof search.token === 'string' ? search.token : undefined,
    email: typeof search.email === 'string' ? search.email : undefined,
  }),
  component: VerifyEmailPage,
});

function StatusIcon({
  tone,
  children,
}: {
  tone: 'pending' | 'success' | 'warning';
  children: ReactNode;
}) {
  const toneClassName =
    tone === 'success'
      ? 'bg-emerald-50 text-emerald-600'
      : tone === 'warning'
        ? 'bg-amber-50 text-amber-600'
        : 'bg-blue-50 text-blue-600';

  return (
    <div
      className={`mx-auto mb-2 flex size-11 items-center justify-center rounded-full ${toneClassName}`}
    >
      {children}
    </div>
  );
}

function VerifyEmailPage() {
  const { token, email: emailFromSearch } = Route.useSearch();
  const verifyMutation = useVerifyEmail();
  const resendMutation = useResendVerification();
  // Prevent duplicate verification requests under React StrictMode:
  // the email verification token is single-use.
  const startedRef = useRef(false);
  const countdown = useCountdown(0);

  const [email, setEmail] = useState(emailFromSearch ?? '');
  const [emailError, setEmailError] = useState<string | null>(null);

  const { mutate } = verifyMutation;

  useEffect(() => {
    if (!token || startedRef.current) {
      return;
    }

    startedRef.current = true;
    mutate({ data: { token } });
  }, [token, mutate]);

  const verifyError = verifyMutation.error
    ? parseApiError(verifyMutation.error)
    : null;
  const resendError = resendMutation.error
    ? parseApiError(resendMutation.error)
    : null;
  const resendRateLimited =
    resendError !== null && isRateLimitError(resendError);

  const handleResend = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Введите корректный e-mail');
      return;
    }

    if (countdown.isRunning || resendMutation.isPending) {
      return;
    }

    setEmailError(null);
    resendMutation.mutate(
      { data: { email: trimmedEmail } },
      {
        onSuccess: () => {
          countdown.start(RESEND_COOLDOWN_SECONDS);
          toast.success('Новая ссылка для активации отправлена');
        },
      },
    );
  };

  if (!token) {
    return (
      <InvalidVerifyLink
        email={email}
        emailError={emailError}
        isPending={resendMutation.isPending}
        secondsLeft={countdown.secondsLeft}
        rateLimited={resendRateLimited}
        errorMessage={resendError?.message}
        onEmailChange={(value) => {
          setEmail(value);
          if (emailError) {
            setEmailError(null);
          }
        }}
        onSubmit={handleResend}
      />
    );
  }

  if (verifyMutation.isSuccess) {
    return (
      <AuthCardLayout>
        <CardHeader className="gap-1.5 text-center">
          <StatusIcon tone="success">
            <CheckCircle2 className="size-5" />
          </StatusIcon>
          <CardTitle className="text-xl">E-mail подтверждён</CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            Аккаунт активирован. Теперь можно войти и присоединиться к команде.
          </div>

          <Button asChild size="lg" className="w-full">
            <Link to="/login">Перейти ко входу</Link>
          </Button>
        </CardContent>
      </AuthCardLayout>
    );
  }

  if (verifyError && isAlreadyVerifiedError(verifyError)) {
    return (
      <AuthCardLayout>
        <CardHeader className="gap-1.5 text-center">
          <StatusIcon tone="success">
            <ShieldCheck className="size-5" />
          </StatusIcon>
          <CardTitle className="text-xl">Адрес уже подтверждён</CardTitle>
          <CardDescription>
            Этот e-mail уже прошёл подтверждение. Можно войти в аккаунт.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Button asChild size="lg" className="w-full">
            <Link to="/login">Перейти ко входу</Link>
          </Button>
        </CardContent>
      </AuthCardLayout>
    );
  }

  if (verifyError) {
    return (
      <InvalidVerifyLink
        email={email}
        emailError={emailError}
        isPending={resendMutation.isPending}
        secondsLeft={countdown.secondsLeft}
        rateLimited={resendRateLimited}
        errorMessage={resendError?.message}
        onEmailChange={(value) => {
          setEmail(value);
          if (emailError) {
            setEmailError(null);
          }
        }}
        onSubmit={handleResend}
      />
    );
  }

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5 text-center">
        <StatusIcon tone="pending">
          <Loader2 className="size-5 animate-spin" />
        </StatusIcon>
        <CardTitle className="text-xl">Подтверждаем e-mail...</CardTitle>
        <CardDescription>
          Проверяем ссылку активации. Это займёт несколько секунд.
        </CardDescription>
      </CardHeader>
    </AuthCardLayout>
  );
}

function InvalidVerifyLink({
  email,
  emailError,
  isPending,
  secondsLeft,
  rateLimited,
  errorMessage,
  onEmailChange,
  onSubmit,
}: {
  email: string;
  emailError: string | null;
  isPending: boolean;
  secondsLeft: number;
  rateLimited: boolean;
  errorMessage?: string;
  onEmailChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const isButtonDisabled = isPending || secondsLeft > 0;

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5 text-center">
        <StatusIcon tone="warning">
          <AlertTriangle className="size-5" />
        </StatusIcon>
        <CardTitle className="text-xl">Ссылка истекла</CardTitle>
        <CardDescription>Аккаунт ещё не активирован.</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Срок действия ссылки — 24 часа. Отправьте новую, чтобы завершить
          регистрацию.
        </div>

        {rateLimited && <EmailLimitAlert />}

        {!rateLimited && errorMessage && (
          <Alert variant="destructive">
            <AlertTitle>Не удалось отправить письмо</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        <form noValidate onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="verify-email">E-mail *</Label>
            <Input
              id="verify-email"
              type="email"
              placeholder="name@example.com"
              autoComplete="email"
              value={email}
              aria-invalid={Boolean(emailError)}
              onChange={(event) => onEmailChange(event.target.value)}
            />
            {emailError && (
              <p className="text-xs text-destructive">{emailError}</p>
            )}
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isButtonDisabled}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {isPending
              ? 'Отправляем...'
              : secondsLeft > 0
                ? `Повторно через ${formatCountdown(secondsLeft)}`
                : 'Отправить новую ссылку'}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          <Link
            to="/login"
            className="font-medium text-primary hover:underline"
          >
            Войти
          </Link>
        </p>
      </CardContent>
    </AuthCardLayout>
  );
}
