import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { createFileRoute, Link } from '@tanstack/react-router';
import { KeyRound, Loader2, MailCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useRequestPasswordReset } from '@/api/generated/auth/auth';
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
import { isRateLimitError } from '@/lib/auth-errors';

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Введите e-mail')
    .email('Введите корректный e-mail'),
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const Route = createFileRoute('/forgot-password')({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const requestMutation = useRequestPasswordReset();
  const countdown = useCountdown(0);
  const [sentEmail, setSentEmail] = useState<string | null>(null);

  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const apiError = requestMutation.error
    ? parseApiError(requestMutation.error)
    : null;
  const rateLimited = apiError !== null && isRateLimitError(apiError);
  const isPending = requestMutation.isPending;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await requestMutation.mutateAsync({ data: { email: values.email } });
      setSentEmail(values.email);
      countdown.start(RESEND_COOLDOWN_SECONDS);
    } catch {
      // The mutation error is rendered above the form.
    }
  });

  const handleResend = () => {
    if (!sentEmail || countdown.isRunning || isPending) {
      return;
    }

    requestMutation.mutate(
      { data: { email: sentEmail } },
      {
        onSuccess: () => {
          countdown.start(RESEND_COOLDOWN_SECONDS);
          toast.success('Письмо для сброса пароля отправлено повторно');
        },
      },
    );
  };

  const handleChangeEmail = () => {
    setSentEmail(null);
    countdown.stop();
    requestMutation.reset();
    form.clearErrors();
  };

  const errorAlert = rateLimited ? (
    <EmailLimitAlert />
  ) : apiError ? (
    <Alert variant="destructive">
      <AlertTitle>Не удалось отправить письмо</AlertTitle>
      <AlertDescription>{apiError.message}</AlertDescription>
    </Alert>
  ) : null;

  if (sentEmail) {
    return (
      <AuthCardLayout>
        <CardHeader className="gap-1.5 text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <MailCheck className="size-5" />
          </div>
          <CardTitle className="text-xl">Проверьте почту</CardTitle>
          <CardDescription>
            Отправили ссылку для сброса пароля на {sentEmail}. Она действует 1
            час.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {errorAlert}

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleResend}
            disabled={isPending || countdown.isRunning}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {isPending
              ? 'Отправляем...'
              : countdown.isRunning
                ? `Повторно через ${formatCountdown(countdown.secondsLeft)}`
                : 'Отправить письмо повторно'}
          </Button>

          <p className="text-center text-xs text-muted-foreground">
            Повторная отправка — раз в 60 секунд.
          </p>

          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="link"
              className="px-0"
              onClick={handleChangeEmail}
            >
              Изменить e-mail
            </Button>
            <Button asChild variant="link" className="px-0">
              <Link to="/login">Назад ко входу</Link>
            </Button>
          </div>
        </CardContent>
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5">
        <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <KeyRound className="size-5" />
        </div>
        <CardTitle className="text-xl">Забыли пароль?</CardTitle>
        <CardDescription>
          Укажите адрес, который использовали при регистрации.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          {errorAlert}

          <div className="space-y-2">
            <Label htmlFor="forgot-email">E-mail *</Label>
            <Input
              id="forgot-email"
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

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isPending}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {isPending ? 'Отправляем...' : 'Отправить ссылку сброса'}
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
