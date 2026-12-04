import { createFileRoute, Link } from '@tanstack/react-router';
import { KeyRound } from 'lucide-react';
import { AuthCardLayout } from '@/components/auth/auth-card-layout';
import { Button } from '@/components/ui/button';
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export const Route = createFileRoute('/forgot-password')({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5">
        <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <KeyRound className="size-5" />
        </div>
        <CardTitle className="text-xl">Восстановление пароля</CardTitle>
        <CardDescription>
          Укажите e-mail, и мы отправим ссылку для сброса пароля.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Полная форма восстановления пароля будет реализована на следующем
          шаге.
        </p>
        <Button asChild variant="outline" className="w-full">
          <Link to="/login">Вернуться ко входу</Link>
        </Button>
      </CardContent>
    </AuthCardLayout>
  );
}
