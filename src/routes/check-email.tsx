import { createFileRoute, Link } from '@tanstack/react-router';
import { Info, Loader2, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useResendVerification } from '@/api/generated/auth/auth';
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
import {
  formatCountdown,
  RESEND_COOLDOWN_SECONDS,
  useCountdown,
} from '@/hooks/use-countdown';
import { parseApiError } from '@/lib/api-error';
import { isRateLimitError } from '@/lib/auth-errors';

interface CheckEmailSearch {
  email?: string;
}

export const Route = createFileRoute('/check-email')({
  validateSearch: (search: Record<string, unknown>): CheckEmailSearch => ({
    email: typeof search.email === 'string' ? search.email : undefined,
  }),
  component: CheckEmailPage,
});

function CheckEmailPage() {
  const { email } = Route.useSearch();
  const { secondsLeft, start } = useCountdown(
    email ? RESEND_COOLDOWN_SECONDS : 0,
  );
  const resendMutation = useResendVerification();

  const apiError = resendMutation.error
    ? parseApiError(resendMutation.error)
    : null;
  const rateLimited = apiError !== null && isRateLimitError(apiError);
  const isPending = resendMutation.isPending;
  const isButtonDisabled = !email || isPending || secondsLeft > 0;

  const handleResend = () => {
    if (!email || isPending || secondsLeft > 0) {
      return;
    }

    resendMutation.mutate(
      { data: { email } },
      {
        onSuccess: () => {
          start(RESEND_COOLDOWN_SECONDS);
          toast.success('Письмо с подтверждением отправлено повторно');
        },
      },
    );
  };

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5 text-center">
        <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <MailCheck className="size-5" />
        </div>
        <CardTitle className="text-xl">Проверьте почту</CardTitle>
        <CardDescription>
          {email
            ? `Отправили ссылку для активации на ${email}`
            : 'Отправили ссылку для активации на вашу почту'}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <Alert>
          <Info />
          <AlertTitle>Адрес пока не подтверждён</AlertTitle>
          <AlertDescription>Ссылка действует 24 часа.</AlertDescription>
        </Alert>

        {rateLimited && <EmailLimitAlert />}

        {apiError && !rateLimited && (
          <Alert variant="destructive">
            <AlertTitle>Не удалось отправить письмо</AlertTitle>
            <AlertDescription>{apiError.message}</AlertDescription>
          </Alert>
        )}

        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={handleResend}
          disabled={isButtonDisabled}
        >
          {isPending && <Loader2 className="size-4 animate-spin" />}
          {isPending
            ? 'Отправляем...'
            : secondsLeft > 0
              ? `Повторно через ${formatCountdown(secondsLeft)}`
              : 'Отправить письмо повторно'}
        </Button>

        <p className="text-center text-xs text-muted-foreground">
          Повторная отправка — раз в 60 секунд, до 5 писем в час.
        </p>

        <Button asChild variant="outline" className="w-full">
          <Link to="/login">Войти</Link>
        </Button>
      </CardContent>
    </AuthCardLayout>
  );
}
