import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { AlertTriangle, CheckCircle2, Loader2, MailOpen } from 'lucide-react';
import { toast } from 'sonner';
import {
  useAcceptInvitation,
  useGetInvitationByToken,
} from '@/api/generated/projects/projects';
import { AuthCardLayout } from '@/components/auth/auth-card-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { parseApiError } from '@/lib/api-error';
import { ROLE_LABELS_RU } from '@/lib/permissions';
import { useAuthStore } from '@/store/auth-store';

export const Route = createFileRoute('/invitations/$token')({
  component: InvitationPage,
});

function formatExpiryDate(value?: string): string {
  if (!value) {
    return '—';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function InvitationPage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const accessToken = useAuthStore((state) => state.accessToken);

  const invitationQuery = useGetInvitationByToken(token);
  const acceptMutation = useAcceptInvitation();

  const invitation = invitationQuery.data;
  const acceptError = acceptMutation.error
    ? parseApiError(acceptMutation.error)
    : null;

  const handleAccept = async () => {
    try {
      await acceptMutation.mutateAsync({ token });
      toast.success('Вы присоединились к проекту');

      if (invitation?.projectId) {
        await navigate({
          to: '/projects/$projectId/bugs',
          params: { projectId: invitation.projectId },
        });
      } else {
        await navigate({ to: '/projects' });
      }
    } catch {
      // Error is rendered inside the card via acceptError.
    }
  };

  if (invitationQuery.isPending) {
    return (
      <AuthCardLayout>
        <CardHeader className="gap-1.5 text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <Loader2 className="size-5 animate-spin" />
          </div>
          <CardTitle className="text-xl">Проверяем приглашение…</CardTitle>
          <CardDescription>Загружаем данные проекта и роли.</CardDescription>
        </CardHeader>
      </AuthCardLayout>
    );
  }

  if (invitationQuery.isError || !invitation) {
    return (
      <AuthCardLayout>
        <CardHeader className="gap-1.5 text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <AlertTriangle className="size-5" />
          </div>
          <CardTitle className="text-xl">Приглашение недействительно</CardTitle>
          <CardDescription>
            Ссылка устарела, была отозвана или уже использована.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Button asChild size="lg" className="w-full">
            <Link to={accessToken ? '/projects' : '/login'}>
              {accessToken ? 'К моим проектам' : 'Перейти ко входу'}
            </Link>
          </Button>
        </CardContent>
      </AuthCardLayout>
    );
  }

  if (invitation.status && invitation.status !== 'PENDING') {
    const isAccepted = invitation.status === 'ACCEPTED';

    return (
      <AuthCardLayout>
        <CardHeader className="gap-1.5 text-center">
          <div
            className={`mx-auto mb-2 flex size-11 items-center justify-center rounded-full ${
              isAccepted
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-amber-50 text-amber-600'
            }`}
          >
            {isAccepted ? (
              <CheckCircle2 className="size-5" />
            ) : (
              <AlertTriangle className="size-5" />
            )}
          </div>
          <CardTitle className="text-xl">
            {isAccepted
              ? 'Приглашение уже принято'
              : invitation.status === 'CANCELLED'
                ? 'Приглашение отозвано'
                : 'Срок приглашения истёк'}
          </CardTitle>
          <CardDescription>
            Проект: {invitation.projectName ?? 'Без названия'}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Button asChild size="lg" className="w-full">
            <Link to={accessToken ? '/projects' : '/login'}>
              {accessToken ? 'К моим проектам' : 'Перейти ко входу'}
            </Link>
          </Button>
        </CardContent>
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout>
      <CardHeader className="gap-1.5 text-center">
        <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <MailOpen className="size-5" />
        </div>
        <CardTitle className="text-xl">Приглашение в проект</CardTitle>
        <CardDescription>
          Вас пригласили присоединиться к команде проекта «
          {invitation.projectName ?? 'Без названия'}».
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <dl className="divide-y rounded-lg border bg-muted/30 px-4 text-sm">
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="shrink-0 whitespace-nowrap text-muted-foreground">
              Проект
            </dt>
            <dd className="text-right font-medium">
              {invitation.projectName ?? 'Без названия'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="shrink-0 whitespace-nowrap text-muted-foreground">
              Роль
            </dt>
            <dd className="text-right">
              {invitation.role ? (
                <Badge variant="secondary">
                  {ROLE_LABELS_RU[invitation.role]}
                </Badge>
              ) : (
                '—'
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="shrink-0 whitespace-nowrap text-muted-foreground">
              E-mail
            </dt>
            <dd className="text-right font-medium break-all">
              {invitation.email ?? '—'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="shrink-0 whitespace-nowrap text-muted-foreground">
              Действует до
            </dt>
            <dd className="text-right font-medium">
              {formatExpiryDate(invitation.expiresAt)}
            </dd>
          </div>
        </dl>

        {acceptError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            {acceptError.message}
          </div>
        )}

        {accessToken ? (
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={acceptMutation.isPending}
            onClick={handleAccept}
          >
            {acceptMutation.isPending && (
              <Loader2 className="size-4 animate-spin" />
            )}
            Принять приглашение
          </Button>
        ) : (
          <div className="space-y-3">
            <p className="text-center text-xs text-muted-foreground">
              Войдите или зарегистрируйтесь, чтобы принять приглашение.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button asChild variant="outline">
                <Link to="/login">Войти</Link>
              </Button>
              <Button asChild>
                <Link
                  to="/register"
                  search={{ email: invitation.email, invitationToken: token }}
                >
                  Регистрация
                </Link>
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </AuthCardLayout>
  );
}
