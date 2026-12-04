import type { FormEvent } from 'react';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CheckCircle2, Clock, Loader2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { AddProjectMemberRequestRole } from '@/api/generated/model';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import {
  getGetProjectQueryKey,
  getListInvitationsQueryKey,
  getListTeamQueryKey,
  useAddMember,
  useCancelInvitation,
  useFinalizeTeam,
  useGetProject,
  useListInvitations,
  useListTeam,
} from '@/api/generated/projects/projects';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { parseApiError } from '@/lib/api-error';
import { ROLE_LABELS_RU } from '@/lib/permissions';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_OPTIONS: ReadonlyArray<{
  value: AddProjectMemberRequestRole;
  label: string;
}> = [
  { value: 'TEAM_LEAD', label: ROLE_LABELS_RU.TEAM_LEAD },
  { value: 'DEVELOPER', label: ROLE_LABELS_RU.DEVELOPER },
  { value: 'TESTER', label: ROLE_LABELS_RU.TESTER },
  { value: 'OBSERVER', label: ROLE_LABELS_RU.OBSERVER },
];

interface ProjectWizardStep2Props {
  projectId: string;
  onFinished: () => void;
}

function getInitials(value?: string): string {
  const source = value?.trim();

  if (!source) {
    return '?';
  }

  const parts = source.split(/\s+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  return source.slice(0, 2).toUpperCase();
}

export function ProjectWizardStep2({
  projectId,
  onFinished,
}: ProjectWizardStep2Props) {
  const queryClient = useQueryClient();
  const projectQuery = useGetProject(projectId);
  const teamQuery = useListTeam(projectId);
  const invitationsQuery = useListInvitations(projectId);
  const profileQuery = useGetCurrentProfile();

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AddProjectMemberRequestRole | ''>('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const project = projectQuery.data;
  const members = teamQuery.data?.members ?? [];
  const pendingInvitations = (invitationsQuery.data ?? []).filter(
    (invitation) => invitation.status === 'PENDING',
  );
  const currentUserId = profileQuery.data?.id;
  const isLoadingTeam = teamQuery.isPending || invitationsQuery.isPending;

  const addMember = useAddMember();
  const cancelInvitation = useCancelInvitation({
    mutation: {
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: getListInvitationsQueryKey(projectId),
        });
        toast.success('Приглашение отозвано');
      },
      onError: (error) => {
        toast.error(parseApiError(error).message);
      },
    },
  });
  const finalizeMutation = useFinalizeTeam({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: getGetProjectQueryKey(projectId),
        });
        onFinished();
      },
      onError: (error) => {
        toast.error(parseApiError(error).message);
      },
    },
  });

  const handleAddMember = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const trimmedEmail = email.trim();
    const nextEmailError = !trimmedEmail
      ? 'Введите email участника'
      : !EMAIL_PATTERN.test(trimmedEmail)
        ? 'Введите корректный email'
        : null;
    const nextRoleError = role ? null : 'Выберите роль для участника';

    setEmailError(nextEmailError);
    setRoleError(nextRoleError);

    if (nextEmailError || nextRoleError || !role) {
      return;
    }

    addMember.mutate(
      {
        projectId,
        data: { email: trimmedEmail, role },
      },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({
            queryKey: getListTeamQueryKey(projectId),
          });
          void queryClient.invalidateQueries({
            queryKey: getListInvitationsQueryKey(projectId),
          });
          void queryClient.invalidateQueries({
            queryKey: getGetProjectQueryKey(projectId),
          });

          setEmail('');
          setRole('');
          setEmailError(null);
          setRoleError(null);
          setFormError(null);
          toast.success('Участник добавлен / приглашение отправлено');
        },
        onError: (error) => {
          setFormError(parseApiError(error).message);
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {projectQuery.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          Не удалось загрузить данные проекта. Обновите страницу и попробуйте
          снова.
        </div>
      ) : projectQuery.isPending ? (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Загружаем данные проекта…
        </div>
      ) : project?.hasActiveTester ? (
        <div className="flex gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <p>
            Команда готова: в проекте есть тимлид и активный тестировщик.
            Проект можно активировать.
          </p>
        </div>
      ) : (
        <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Clock className="mt-0.5 size-4 shrink-0" />
          <p>
            Проект создан как черновик. Добавьте тестировщика: после того как он
            примет приглашение, кнопка «Завершить» станет доступна и проект
            активируется.
          </p>
        </div>
      )}

      <Card>
        <CardHeader className="gap-1">
          <CardTitle>Участники команды</CardTitle>
          <p className="text-sm text-muted-foreground">
            Добавьте участников или отправьте приглашение по email. Для
            активации проекта нужен активный тестировщик.
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          <form
            noValidate
            onSubmit={handleAddMember}
            className="rounded-lg border bg-muted/30 p-4"
          >
            <h3 className="text-sm font-semibold">Добавить участника</h3>

            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex-1 space-y-2">
                <Label htmlFor="member-email">Email</Label>
                <Input
                  id="member-email"
                  type="email"
                  autoComplete="email"
                  placeholder="colleague@example.com"
                  value={email}
                  aria-invalid={Boolean(emailError)}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (emailError) {
                      setEmailError(null);
                    }
                  }}
                />
                {emailError && (
                  <p className="text-xs text-destructive">{emailError}</p>
                )}
              </div>

              <div className="w-full space-y-2 sm:w-52">
                <Label htmlFor="member-role">Роль</Label>
                <Select
                  value={role || undefined}
                  onValueChange={(value) => {
                    setRole(value as AddProjectMemberRequestRole);
                    if (roleError) {
                      setRoleError(null);
                    }
                  }}
                >
                  <SelectTrigger
                    id="member-role"
                    className="w-full"
                    aria-invalid={Boolean(roleError)}
                  >
                    <SelectValue placeholder="Выберите роль" />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {roleError && (
                  <p className="text-xs text-destructive">{roleError}</p>
                )}
              </div>

              <Button
                type="submit"
                className="sm:mt-[22px] sm:shrink-0"
                disabled={addMember.isPending}
              >
                {addMember.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <UserPlus className="size-4" />
                )}
                Добавить
              </Button>
            </div>

            {formError && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {formError}
              </p>
            )}
          </form>

          <div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Участник</TableHead>
                  <TableHead>Роль</TableHead>
                  <TableHead>Статус</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Действие</span>
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {members.map((member, index) => {
                  const displayName =
                    member.user?.fullName ?? member.user?.email ?? 'Участник';
                  const isCurrentUser = Boolean(
                    currentUserId && member.user?.id === currentUserId,
                  );

                  return (
                    <TableRow
                      key={member.id ?? member.user?.id ?? `member-${index}`}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                            {getInitials(displayName)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {displayName}
                            </p>
                            {member.user?.email && (
                              <p className="truncate text-xs text-muted-foreground">
                                {member.user.email}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        {member.role ? ROLE_LABELS_RU[member.role] : '—'}
                      </TableCell>

                      <TableCell>
                        <Badge
                          variant="outline"
                          className="border-emerald-200 bg-emerald-50 text-emerald-700"
                        >
                          Активен
                        </Badge>
                      </TableCell>

                      <TableCell className="text-right text-xs text-muted-foreground">
                        {isCurrentUser ? 'Это вы' : null}
                      </TableCell>
                    </TableRow>
                  );
                })}

                {pendingInvitations.map((invitation, index) => {
                  const isCancelling =
                    cancelInvitation.isPending &&
                    cancelInvitation.variables?.invitationId === invitation.id;

                  return (
                    <TableRow
                      key={invitation.id ?? `invitation-${index}`}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-xs font-semibold text-amber-700">
                            {getInitials(invitation.email)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {invitation.email ?? 'Приглашение'}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Ожидает принятия
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        {invitation.role
                          ? ROLE_LABELS_RU[invitation.role]
                          : '—'}
                      </TableCell>

                      <TableCell>
                        <Badge
                          variant="outline"
                          className="border-amber-200 bg-amber-50 text-amber-700"
                        >
                          Приглашена
                        </Badge>
                      </TableCell>

                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          disabled={!invitation.id || isCancelling}
                          onClick={() => {
                            if (!invitation.id) {
                              return;
                            }

                            cancelInvitation.mutate({
                              projectId,
                              invitationId: invitation.id,
                            });
                          }}
                        >
                          {isCancelling && (
                            <Loader2 className="size-3.5 animate-spin" />
                          )}
                          Отозвать
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}

                {isLoadingTeam && (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="py-8 text-center text-sm text-muted-foreground"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="size-4 animate-spin" />
                        Загружаем участников…
                      </span>
                    </TableCell>
                  </TableRow>
                )}

                {!isLoadingTeam &&
                  members.length === 0 &&
                  pendingInvitations.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="py-8 text-center text-sm text-muted-foreground"
                      >
                        В команде пока никого нет. Добавьте первого участника.
                      </TableCell>
                    </TableRow>
                  )}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t pt-6 sm:flex-row sm:items-center sm:justify-between">
            <Button asChild variant="outline">
              <Link to="/projects">Сохранить черновик и выйти</Link>
            </Button>

            <Button
              type="button"
              className="bg-blue-600 text-white hover:bg-blue-700"
              disabled={
                !project?.hasActiveTester || finalizeMutation.isPending
              }
              onClick={() => finalizeMutation.mutate({ projectId })}
            >
              {finalizeMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Завершить
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
