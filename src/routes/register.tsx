import { useState } from 'react';
import type { ParsedApiError } from '@/lib/api-error';
import { zodResolver } from '@hookform/resolvers/zod';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRegister } from '@/api/generated/auth/auth';
import { AuthCardLayout } from '@/components/auth/auth-card-layout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseApiError } from '@/lib/api-error';
import { getPasswordStrength } from '@/lib/password-strength';

const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Имя должно содержать от 2 до 60 символов')
    .max(60, 'Имя должно содержать от 2 до 60 символов'),
  email: z
    .string()
    .trim()
    .min(1, 'Введите e-mail')
    .email('Введите корректный e-mail'),
  password: z
    .string()
    .min(8, 'Минимум 8 символов, буквы и цифры')
    .refine(
      (value) => /[A-Za-zА-Яа-яЁё]/.test(value) && /\d/.test(value),
      'Пароль должен содержать буквы и цифры',
    ),
  acceptTerms: z
    .boolean()
    .refine(
      (value) => value === true,
      'Отметьте согласие с условиями использования',
    ),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

interface RegisterSearch {
  email?: string;
  invitationToken?: string;
}

export const Route = createFileRoute('/register')({
  validateSearch: (search: Record<string, unknown>): RegisterSearch => ({
    email:
      typeof search.email === 'string' && search.email.trim().length > 0
        ? search.email.trim()
        : undefined,
    invitationToken:
      typeof search.invitationToken === 'string' &&
      search.invitationToken.trim().length > 0
        ? search.invitationToken.trim()
        : undefined,
  }),
  component: RegisterPage,
});

function isEmailAlreadyRegistered(error: ParsedApiError): boolean {
  if (/invitation|приглаш/i.test(error.message)) {
    return false;
  }

  if (error.status === 409) {
    return true;
  }

  const code = (error.code ?? '').toUpperCase();
  if (
    code.includes('EMAIL_ALREADY_EXISTS') ||
    code.includes('EMAIL_EXISTS') ||
    code.includes('ALREADY_EXISTS')
  ) {
    return true;
  }

  return /email|e-mail|почт|существу/i.test(error.message);
}

function RegisterPage() {
  const { email: initialEmail, invitationToken } = Route.useSearch();
  const navigate = useNavigate();
  const registerMutation = useRegister();
  const [showPassword, setShowPassword] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: initialEmail ?? '',
      password: '',
      acceptTerms: false,
    },
  });

  const passwordValue = form.watch('password');
  const passwordStrength = getPasswordStrength(passwordValue);

  const apiError = registerMutation.error
    ? parseApiError(registerMutation.error)
    : null;
  const emailTaken = apiError !== null && isEmailAlreadyRegistered(apiError);
  const isPending = registerMutation.isPending;

  const onSubmit = form.handleSubmit(async (values) => {
    registerMutation.reset();

    try {
      await registerMutation.mutateAsync({
        data: {
          fullName: values.fullName,
          email: values.email,
          password: values.password,
          invitationToken: invitationToken || undefined,
        },
      });
      await navigate({
        to: '/check-email',
        search: { email: values.email },
      });
    } catch {
      // The mutation error is rendered below the form heading.
    }
  });

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5">
        <CardTitle className="text-xl">Создать аккаунт</CardTitle>
        <CardDescription>
          Соберите команду и доведите исправления до релиза.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          {apiError && !emailTaken && (
            <Alert variant="destructive">
              <AlertTitle>Не удалось создать аккаунт</AlertTitle>
              <AlertDescription>{apiError.message}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="fullName">Имя *</Label>
            <Input
              id="fullName"
              placeholder="Катя Андреева"
              autoComplete="name"
              aria-invalid={Boolean(form.formState.errors.fullName)}
              {...form.register('fullName')}
            />
            {!form.formState.errors.fullName && (
              <p className="text-xs text-muted-foreground">
                От 2 до 60 символов
              </p>
            )}
            {form.formState.errors.fullName && (
              <p className="text-xs text-destructive">
                {form.formState.errors.fullName.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-email">E-mail *</Label>
            <Input
              id="register-email"
              type="email"
              placeholder="name@example.com"
              autoComplete="email"
              aria-invalid={Boolean(form.formState.errors.email) || emailTaken}
              {...form.register('email')}
            />
            {form.formState.errors.email && (
              <p className="text-xs text-destructive">
                {form.formState.errors.email.message}
              </p>
            )}
            {emailTaken && (
              <div className="space-y-1 text-xs text-destructive">
                <p>Этот e-mail уже занят. Войдите или укажите другой.</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link
                    to="/login"
                    className="font-medium underline underline-offset-2 hover:no-underline"
                  >
                    Войти
                  </Link>
                  <Link
                    to="/forgot-password"
                    className="font-medium underline underline-offset-2 hover:no-underline"
                  >
                    Восстановить пароль
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-password">Пароль *</Label>
            <div className="relative">
              <Input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Придумайте пароль"
                autoComplete="new-password"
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
            {passwordValue.length > 0 && (
              <div className="space-y-1.5">
                <div
                  className="flex gap-1"
                  role="progressbar"
                  aria-label="Надёжность пароля"
                  aria-valuemin={0}
                  aria-valuemax={6}
                  aria-valuenow={passwordStrength.score}
                >
                  {Array.from({ length: 6 }, (_, index) => (
                    <span
                      key={index}
                      className={`h-1.5 flex-1 rounded-full ${
                        index < passwordStrength.score
                          ? passwordStrength.barClassName
                          : 'bg-muted'
                      }`}
                    />
                  ))}
                </div>
                <p className={`text-xs ${passwordStrength.textClassName}`}>
                  Надёжность пароля: {passwordStrength.label}
                </p>
              </div>
            )}
            {!form.formState.errors.password && passwordValue.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Минимум 8 символов, буквы и цифры
              </p>
            )}
            {form.formState.errors.password && (
              <p className="text-xs text-destructive">
                {form.formState.errors.password.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <Controller
                control={form.control}
                name="acceptTerms"
                render={({ field }) => (
                  <Checkbox
                    id="acceptTerms"
                    ref={field.ref}
                    checked={field.value}
                    onCheckedChange={(checked) =>
                      field.onChange(checked === true)
                    }
                    onBlur={field.onBlur}
                    className="mt-0.5"
                    aria-invalid={Boolean(form.formState.errors.acceptTerms)}
                  />
                )}
              />
              <div className="text-sm leading-snug font-normal">
                <Label htmlFor="acceptTerms" className="inline font-normal">
                  Я принимаю
                </Label>{' '}
                <button
                  type="button"
                  onClick={() => setTermsOpen(true)}
                  className="text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  условия использования
                </button>
              </div>
            </div>
            {form.formState.errors.acceptTerms && (
              <p className="text-xs text-destructive">
                {form.formState.errors.acceptTerms.message}
              </p>
            )}
          </div>

          <Dialog open={termsOpen} onOpenChange={setTermsOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Условия использования</DialogTitle>
                <DialogDescription>
                  Правила работы в системе BugTrack
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                  BugTrack — рабочее пространство команды для учёта багов, задач
                  и релизов.
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    Указывайте достоверные данные при регистрации и используйте
                    один аккаунт для работы.
                  </li>
                  <li>
                    Описывайте баги корректно: не публикуйте чужие персональные
                    данные, конфиденциальную информацию и вредоносный контент.
                  </li>
                  <li>
                    Не передавайте доступ к аккаунту третьим лицам:
                    ответственность за действия в системе несёт владелец учётной
                    записи.
                  </li>
                  <li>
                    Администраторы проекта могут изменять роли и ограничивать
                    доступ при нарушении правил.
                  </li>
                </ul>
                <p>
                  Продолжая регистрацию, вы подтверждаете, что ознакомились с
                  этими правилами и согласны их соблюдать.
                </p>
              </div>
            </DialogContent>
          </Dialog>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isPending}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {isPending ? 'Создание...' : 'Зарегистрироваться'}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            Уже есть аккаунт?{' '}
            <Link
              to="/login"
              className="font-medium text-primary hover:underline"
            >
              Войти
            </Link>
          </p>
        </form>
      </CardContent>
    </AuthCardLayout>
  );
}
