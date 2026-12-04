import { createFileRoute, Link } from '@tanstack/react-router';
import { MailCheck } from 'lucide-react';
import { AuthCardLayout } from '@/components/auth/auth-card-layout';
import { Button } from '@/components/ui/button';
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface CheckEmailSearch {
  email?: string;
}

export const Route = createFileRoute('/check-email')({
  validateSearch: (
    search: Record<string, unknown>,
  ): CheckEmailSearch => ({
    email: typeof search.email === 'string' ? search.email : undefined,
  }),
  component: CheckEmailPage,
});

function CheckEmailPage() {
  const { email } = Route.useSearch();

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5 text-center">
        <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <MailCheck className="size-5" />
        </div>
        <CardTitle className="text-xl">Проверьте почту</CardTitle>
        <CardDescription>
          Мы отправили письмо со ссылкой для подтверждения аккаунта
          {email ? ` на ${email}` : ''}.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <p className="text-center text-sm text-muted-foreground">
          Перейдите по ссылке из письма, чтобы завершить регистрацию.
        </p>
        <Button asChild variant="outline" className="w-full">
          <Link to="/login">Вернуться ко входу</Link>
        </Button>
      </CardContent>
    </AuthCardLayout>
  );
}
