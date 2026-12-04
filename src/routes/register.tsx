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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseApiError } from '@/lib/api-error';

const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Введите имя (от 2 до 60 символов)')
    .max(60, 'Введите имя (от 2 до 60 символов)'),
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
    .refine((value) => value === true, 'Примите условия использования'),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export const Route = createFileRoute('/register')({
  component: RegisterPage,
});

function isEmailAlreadyRegistered(error: ParsedApiError): boolean {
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
  const navigate = useNavigate();
  const registerMutation = useRegister();
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      acceptTerms: false,
    },
  });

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
          {apiError &&
            (emailTaken ? (
              <Alert variant="destructive">
                <AlertTitle>Такой e-mail уже зарегистрирован</AlertTitle>
                <AlertDescription>
                  <p>
                    Возможно, вы уже создавали аккаунт. Войдите или восстановите
                    пароль.
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <Link
                      to="/login"
                      className="font-medium text-primary hover:underline"
                    >
                      Войти
                    </Link>
                    <Link
                      to="/forgot-password"
                      className="font-medium text-primary hover:underline"
                    >
                      Восстановить пароль
                    </Link>
                  </div>
                </AlertDescription>
              </Alert>
            ) : (
              <Alert variant="destructive">
                <AlertTitle>Не удалось создать аккаунт</AlertTitle>
                <AlertDescription>{apiError.message}</AlertDescription>
              </Alert>
            ))}

          <div className="space-y-2">
            <Label htmlFor="fullName">Имя *</Label>
            <Input
              id="fullName"
              placeholder="Катя Андреева"
              autoComplete="name"
              aria-invalid={Boolean(form.formState.errors.fullName)}
              {...form.register('fullName')}
            />
            <p className="text-xs text-muted-foreground">
              От 2 до 60 символов
            </p>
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
            <p className="text-xs text-muted-foreground">
              Минимум 8 символов, буквы и цифры
            </p>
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
                    aria-invalid={Boolean(
                      form.formState.errors.acceptTerms,
                    )}
                  />
                )}
              />
              <Label
                htmlFor="acceptTerms"
                className="font-normal leading-snug"
              >
                Я принимаю условия использования
              </Label>
            </div>
            {form.formState.errors.acceptTerms && (
              <p className="text-xs text-destructive">
                {form.formState.errors.acceptTerms.message}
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
