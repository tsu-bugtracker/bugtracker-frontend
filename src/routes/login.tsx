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
import { parseApiError } from '@/lib/api-error';
import { useAuthStore } from '@/store/auth-store';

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
  | 'service'
  | 'unknown';

export const Route = createFileRoute('/login')({
  component: LoginPage,
});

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

  if (code.includes('NOT_VERIFIED') || code.includes('UNVERIFIED')) {
    return 'unverified';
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

function LoginErrorAlert({
  kind,
  error,
  onResend,
  isResending,
}: {
  kind: LoginErrorKind;
  error: ParsedApiError;
  onResend: () => void;
  isResending: boolean;
}) {
  if (kind === 'invalid') {
    return (
      <Alert variant="destructive">
        <AlertTitle>Неверный e-mail или пароль</AlertTitle>
      </Alert>
    );
  }

  if (kind === 'blocked') {
    return (
      <Alert variant="destructive">
        <AlertTitle>Аккаунт заблокирован</AlertTitle>
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    );
  }

  if (kind === 'unverified') {
    return (
      <Alert variant="destructive">
        <AlertTitle>Подтвердите e-mail</AlertTitle>
        <AlertDescription>
          <p>{error.message}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResend}
            disabled={isResending}
          >
            {isResending && <Loader2 className="size-3.5 animate-spin" />}
            Отправить письмо повторно
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (kind === 'service') {
    return (
      <Alert variant="destructive">
        <AlertTitle>Сервис временно недоступен. Попробуйте позже</AlertTitle>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive">
      <AlertTitle>Не удалось войти</AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  );
}

function LoginForm() {
  const navigate = useNavigate();
  const setTokens = useAuthStore((state) => state.setTokens);
  const [showPassword, setShowPassword] = useState(false);

  const loginMutation = useLogin();
  const resendMutation = useResendVerification({
    mutation: {
      onSuccess: () =>
        toast.success('Письмо с подтверждением отправлено повторно'),
      onError: (error) => toast.error(parseApiError(error).message),
    },
  });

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

  const handleResendVerification = () => {
    const email = form.getValues('email').trim();

    if (!email) {
      toast.error('Введите e-mail');
      return;
    }

    resendMutation.mutate({ data: { email } });
  };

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
            <LoginErrorAlert
              kind={errorKind}
              error={apiError}
              onResend={handleResendVerification}
              isResending={resendMutation.isPending}
            />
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
