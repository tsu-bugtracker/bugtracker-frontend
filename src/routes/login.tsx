import { useState } from 'react';
import type { ParsedApiError } from '@/lib/api-error';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  createFileRoute,
  Link,
  Navigate,
  useNavigate,
} from '@tanstack/react-router';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useLogin,
  useResendVerification,
} from '@/api/generated/auth/auth';
import { AuthCardLayout } from '@/components/auth/auth-card-layout';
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
import { isRateLimitError } from '@/lib/auth-errors';
import { useAuthStore } from '@/store/auth-store';

const RATE_LIMIT_COOLDOWN_SECONDS = 900;

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Введите e-mail')
    .email('Введите корректный e-mail'),
  password: z.string().min(1, 'Введите пароль'),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type LoginErrorKind =
  | 'invalid'
  | 'blocked'
  | 'unverified'
  | 'rateLimit'
  | 'service'
  | 'unknown';

export const Route = createFileRoute('/login')({
  component: LoginPage,
});

const GENERIC_ERROR_MESSAGES = new Set([
  'Не удалось выполнить запрос. Попробуйте ещё раз.',
  'Сервис временно недоступен. Попробуйте позже',
]);

function isGenericErrorMessage(message: string): boolean {
  const trimmed = message.trim();

  return (
    !trimmed ||
    GENERIC_ERROR_MESSAGES.has(trimmed) ||
    /^request failed with status code/i.test(trimmed)
  );
}

function getLoginErrorKind(error: ParsedApiError | null): LoginErrorKind | null {
  if (!error) {
    return null;
  }

  const code = (error.code ?? '').toUpperCase();

  if (
    code.includes('BLOCKED') ||
    code.includes('LOCKED') ||
    error.status === 423
  ) {
    return 'blocked';
  }

  if (
    code.includes('NOT_VERIFIED') ||
    code.includes('UNVERIFIED') ||
    code.includes('INACTIVE') ||
    (error.status === 403 &&
      /not verified|inactive|email/i.test(error.message))
  ) {
    return 'unverified';
  }

  if (error.status === 429 || isRateLimitError(error)) {
    return 'rateLimit';
  }

  if (error.isNetworkOrServerError) {
    return 'service';
  }

  if (error.status === 401 || error.status === 400) {
    return 'invalid';
  }

  return 'unknown';
}

function LoginPage() {
  const accessToken = useAuthStore((state) => state.accessToken);

  if (accessToken) {
    return <Navigate to="/projects" replace />;
  }

  return <LoginForm />;
}

function LoginFormError({
  kind,
  error,
}: {
  kind: LoginErrorKind;
  error: ParsedApiError;
}) {
  if (kind === 'invalid') {
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
      >
        Неверный e-mail или пароль.
      </div>
    );
  }

  if (kind === 'service') {
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
      >
        Сервис временно недоступен. Попробуйте позже.
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {error.message}
    </div>
  );
}

function BlockedState({
  error,
  onBack,
}: {
  error: ParsedApiError;
  onBack: () => void;
}) {
  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5">
        <CardTitle className="text-xl">Аккаунт заблокирован</CardTitle>
        <CardDescription>
          Администратор ограничил доступ к вашему аккаунту.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {isGenericErrorMessage(error.message)
            ? 'Вход невозможен, пока ограничение не будет снято.'
            : error.message}
        </div>

        <Button asChild size="lg" className="w-full">
          <a href="mailto:support@bugtracker.orexi4.ru">
            Написать в поддержку
          </a>
        </Button>

        <Button
          type="button"
          variant="link"
          className="w-full"
          onClick={onBack}
        >
          Войти под другим аккаунтом
        </Button>
      </CardContent>
    </AuthCardLayout>
  );
}

function UnverifiedState({
  email,
  onBack,
}: {
  email: string;
  onBack: () => void;
}) {
  const { secondsLeft, start } = useCountdown(0);
  const resendMutation = useResendVerification();
  const isPending = resendMutation.isPending;
  const isDisabled = isPending || secondsLeft > 0;

  const handleResend = () => {
    if (isDisabled) {
      return;
    }

    resendMutation.mutate(
      { data: { email } },
      {
        onSuccess: () => {
          start(RESEND_COOLDOWN_SECONDS);
          toast.success('Письмо с подтверждением отправлено повторно');
        },
        onError: (error) => toast.error(parseApiError(error).message),
      },
    );
  };

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5">
        <CardTitle className="text-xl">Подтвердите e-mail</CardTitle>
        <CardDescription>Аккаунт ещё не активирован.</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Мы отправили письмо на {email}. Перейдите по ссылке из письма, чтобы
          войти.
        </div>

        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={handleResend}
          disabled={isDisabled}
        >
          {isPending && <Loader2 className="size-4 animate-spin" />}
          {secondsLeft > 0
            ? `Отправить повторно через ${formatCountdown(secondsLeft)}`
            : 'Отправить письмо повторно'}
        </Button>

        <p className="text-center text-xs text-muted-foreground">
          Письмо не пришло? Проверьте папку «Спам».
        </p>

        <Button
          type="button"
          variant="link"
          className="w-full"
          onClick={onBack}
        >
          Войти под другим аккаунтом
        </Button>
      </CardContent>
    </AuthCardLayout>
  );
}

function RateLimitState({ onBack }: { onBack: () => void }) {
  const { secondsLeft } = useCountdown(RATE_LIMIT_COOLDOWN_SECONDS);

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5">
        <CardTitle className="text-xl">Вход недоступен</CardTitle>
        <CardDescription>
          Слишком много неудачных попыток входа.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          Вход заблокирован на 15 минут из соображений безопасности.
        </div>

        <div className="space-y-1 text-center">
          <p className="text-sm text-muted-foreground">
            Повторите попытку через
          </p>
          <p className="text-3xl font-semibold tabular-nums">
            {formatCountdown(secondsLeft)}
          </p>
        </div>

        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={secondsLeft > 0}
          onClick={onBack}
        >
          Войти
        </Button>

        <Button asChild variant="link" className="w-full">
          <Link to="/forgot-password">Восстановить пароль</Link>
        </Button>
      </CardContent>
    </AuthCardLayout>
  );
}

function LoginForm() {
  const navigate = useNavigate();
  const setTokens = useAuthStore((state) => state.setTokens);
  const [showPassword, setShowPassword] = useState(false);

  const loginMutation = useLogin();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const apiError = loginMutation.error
    ? parseApiError(loginMutation.error)
    : null;
  const errorKind = getLoginErrorKind(apiError);
  const isPending = loginMutation.isPending;

  const onSubmit = form.handleSubmit(async (values) => {
    loginMutation.reset();

    try {
      const result = await loginMutation.mutateAsync({ data: values });

      if (!result.accessToken || !result.refreshToken) {
        toast.error('Не удалось войти. Попробуйте ещё раз.');
        return;
      }

      setTokens(result.accessToken, result.refreshToken);
      await navigate({ to: '/projects' });
    } catch {
      // The mutation error is rendered above the form.
    }
  });

  const handleResetError = () => loginMutation.reset();

  if (errorKind === 'blocked' && apiError) {
    return <BlockedState error={apiError} onBack={handleResetError} />;
  }

  if (errorKind === 'unverified' && apiError) {
    return (
      <UnverifiedState
        email={form.getValues('email').trim()}
        onBack={handleResetError}
      />
    );
  }

  if (errorKind === 'rateLimit' && apiError) {
    return <RateLimitState onBack={handleResetError} />;
  }

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5">
        <CardTitle className="text-xl">С возвращением</CardTitle>
        <CardDescription>
          Войдите, чтобы продолжить работу с проектами.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          {errorKind && apiError && (
            <LoginFormError kind={errorKind} error={apiError} />
          )}

          <div className="space-y-2">
            <Label htmlFor="login-email">E-mail *</Label>
            <Input
              id="login-email"
              type="email"
              placeholder="name@example.com"
              autoComplete="email"
              aria-invalid={Boolean(form.formState.errors.email)}
              {...form.register('email')}
            />
            {form.formState.errors.email && (
              <p className="text-xs text-destructive">
                {form.formState.errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="login-password">Пароль *</Label>
              <Link
                to="/forgot-password"
                className="text-sm font-medium text-primary hover:underline"
              >
                Забыли пароль?
              </Link>
            </div>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Введите пароль"
                autoComplete="current-password"
                className="pr-10"
                aria-invalid={Boolean(form.formState.errors.password)}
                {...form.register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
            {form.formState.errors.password && (
              <p className="text-xs text-destructive">
                {form.formState.errors.password.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isPending}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {isPending ? 'Вход...' : 'Войти'}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            Нет аккаунта?{' '}
            <Link
              to="/register"
              className="font-medium text-primary hover:underline"
            >
              Зарегистрироваться
            </Link>
          </p>
        </form>
      </CardContent>
    </AuthCardLayout>
  );
}
