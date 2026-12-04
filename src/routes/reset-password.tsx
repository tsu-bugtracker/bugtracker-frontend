import { useState } from 'react';
import type { ParsedApiError } from '@/lib/api-error';
import { zodResolver } from '@hookform/resolvers/zod';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useConfirmPasswordReset } from '@/api/generated/auth/auth';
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
import { getPasswordStrength } from '@/lib/password-strength';

interface ResetPasswordSearch {
  token?: string;
}

const resetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, 'Минимум 8 символов, буквы и цифры')
      .max(128, 'Максимум 128 символов')
      .refine(
        (value) => /[A-Za-zА-Яа-яЁё]/.test(value) && /\d/.test(value),
        'Пароль должен содержать буквы и цифры',
      ),
    confirmPassword: z.string().min(1, 'Повторите пароль'),
  })
  .refine((values) => values.confirmPassword === values.newPassword, {
    message: 'Пароли не совпадают',
    path: ['confirmPassword'],
  });

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

function isInvalidResetLinkError(error: ParsedApiError): boolean {
  if ([400, 404, 410].includes(error.status ?? 0)) {
    return true;
  }

  const code = (error.code ?? '').toUpperCase();
  if (/TOKEN|EXPIRED|LINK|RESET/.test(code)) {
    return true;
  }

  return /токен|ссылк|истёк|истек|token|expired|invalid link/i.test(
    error.message,
  );
}

export const Route = createFileRoute('/reset-password')({
  validateSearch: (search: Record<string, unknown>): ResetPasswordSearch => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  component: ResetPasswordPage,
});

function PasswordVisibilityButton({
  isVisible,
  onToggle,
}: {
  isVisible: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
      aria-label={isVisible ? 'Скрыть пароль' : 'Показать пароль'}
    >
      {isVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  );
}

function InvalidResetLink() {
  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5 text-center">
        <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <AlertTriangle className="size-5" />
        </div>
        <CardTitle className="text-xl">Ссылка недействительна</CardTitle>
        <CardDescription>
          Ссылка для сброса пароля устарела или уже была использована. Запросите
          новую, чтобы продолжить.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <Button asChild size="lg" className="w-full">
          <Link to="/forgot-password">Запросить новую ссылку</Link>
        </Button>

        <p className="text-center text-sm text-muted-foreground">
          <Link
            to="/login"
            className="font-medium text-primary hover:underline"
          >
            Назад ко входу
          </Link>
        </p>
      </CardContent>
    </AuthCardLayout>
  );
}

function PasswordResetSuccess() {
  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5 text-center">
        <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="size-5" />
        </div>
        <CardTitle className="text-xl">Пароль изменён</CardTitle>
        <CardDescription>
          Теперь вы можете войти в систему с новым паролем.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <Button asChild size="lg" className="w-full">
          <Link to="/login">Войти</Link>
        </Button>
      </CardContent>
    </AuthCardLayout>
  );
}

function ResetPasswordPage() {
  const { token: rawToken } = Route.useSearch();
  const token = rawToken?.trim() ?? '';
  const resetMutation = useConfirmPasswordReset();
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      newPassword: '',
      confirmPassword: '',
    },
  });

  const newPassword = form.watch('newPassword');
  const strength = getPasswordStrength(newPassword);

  const apiError = resetMutation.error
    ? parseApiError(resetMutation.error)
    : null;
  const invalidLink = apiError !== null && isInvalidResetLinkError(apiError);
  const isPending = resetMutation.isPending;

  const onSubmit = form.handleSubmit(async (values) => {
    if (!token) {
      return;
    }

    resetMutation.reset();

    try {
      await resetMutation.mutateAsync({
        data: {
          token,
          newPassword: values.newPassword,
        },
      });
    } catch {
      // The mutation error is rendered above the form.
    }
  });

  if (!token || invalidLink) {
    return <InvalidResetLink />;
  }

  if (resetMutation.isSuccess) {
    return <PasswordResetSuccess />;
  }

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5">
        <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <KeyRound className="size-5" />
        </div>
        <CardTitle className="text-xl">Новый пароль</CardTitle>
        <CardDescription>
          Придумайте надёжный пароль для вашего аккаунта.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          {apiError && (
            <Alert variant="destructive">
              <AlertTitle>Не удалось сохранить пароль</AlertTitle>
              <AlertDescription>{apiError.message}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="newPassword">Новый пароль *</Label>
            <div className="relative">
              <Input
                id="newPassword"
                type={showNewPassword ? 'text' : 'password'}
                placeholder="Придумайте пароль"
                autoComplete="new-password"
                className="pr-10"
                aria-invalid={Boolean(form.formState.errors.newPassword)}
                {...form.register('newPassword')}
              />
              <PasswordVisibilityButton
                isVisible={showNewPassword}
                onToggle={() => setShowNewPassword((value) => !value)}
              />
            </div>

            {newPassword.length > 0 && (
              <div className="space-y-1.5">
                <div
                  className="flex gap-1"
                  role="progressbar"
                  aria-label="Надёжность пароля"
                  aria-valuemin={0}
                  aria-valuemax={6}
                  aria-valuenow={strength.score}
                >
                  {Array.from({ length: 6 }, (_, index) => (
                    <span
                      key={index}
                      className={`h-1.5 flex-1 rounded-full ${
                        index < strength.score
                          ? strength.barClassName
                          : 'bg-muted'
                      }`}
                    />
                  ))}
                </div>
                <p className={`text-xs ${strength.textClassName}`}>
                  Надёжность пароля: {strength.label}
                </p>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Минимум 8 символов, буквы и цифры
            </p>
            {form.formState.errors.newPassword && (
              <p className="text-xs text-destructive">
                {form.formState.errors.newPassword.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Повтор пароля *</Label>
            <div className="relative">
              <Input
                id="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                placeholder="Повторите пароль"
                autoComplete="new-password"
                className="pr-10"
                aria-invalid={Boolean(form.formState.errors.confirmPassword)}
                {...form.register('confirmPassword')}
              />
              <PasswordVisibilityButton
                isVisible={showConfirmPassword}
                onToggle={() => setShowConfirmPassword((value) => !value)}
              />
            </div>
            {form.formState.errors.confirmPassword && (
              <p className="text-xs text-destructive">
                {form.formState.errors.confirmPassword.message}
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
            {isPending ? 'Сохранение...' : 'Сохранить пароль'}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            <Link
              to="/login"
              className="font-medium text-primary hover:underline"
            >
              Назад ко входу
            </Link>
          </p>
        </form>
      </CardContent>
    </AuthCardLayout>
  );
}
