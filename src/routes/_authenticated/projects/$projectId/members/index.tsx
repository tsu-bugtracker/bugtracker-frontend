import { Fragment, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { UserPlus } from 'lucide-react';
import type {
  AddProjectMemberRequestRole,
  ProjectInvitationDto,
  ProjectMemberDto,
} from '@/api/generated/model';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import { useGetProject, useListTeam } from '@/api/generated/projects/projects';
import { CancelInvitationDialog } from '@/components/projects/members/cancel-invitation-dialog';
import { ChangeRoleDialog } from '@/components/projects/members/change-role-dialog';
import { InviteMemberDialog } from '@/components/projects/members/invite-member-dialog';
import { RemoveMemberDialog } from '@/components/projects/members/remove-member-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { canManageTeam, ROLE_LABELS_RU } from '@/lib/permissions';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/members/',
)({
  component: MembersPage,
});

const ROLE_DESCRIPTIONS = [
  {
    title: 'Тимлид',
    description: 'Планирует исправления, управляет участниками и релизами.',
  },
  {
    title: 'Разработчик',
    description: 'Берёт баги в работу и передаёт исправления на проверку.',
  },
  {
    title: 'Тестировщик',
    description: 'Регистрирует, проверяет, закрывает и переоткрывает баги.',
  },
  {
    title: 'Наблюдатель',
    description: 'Просматривает проект без действий изменения.',
  },
] as const;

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

function pluralizeRu(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const abs = Math.abs(count);
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 19) {
    return many;
  }
  const mod10 = abs % 10;
  if (mod10 === 1) {
    return one;
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return few;
  }
  return many;
}

function formatMembersSubtitle(
  projectName: string,
  canManage: boolean,
  hasActiveTester: boolean,
  membersCount: number,
  invitationsCount: number,
): string {
  if (!canManage) {
    return `${projectName} · только просмотр`;
  }

  if (!hasActiveTester) {
    return `${projectName} · ${membersCount} ${pluralizeRu(membersCount, 'участник', 'участника', 'участников')}, команда не укомплектована`;
  }

  return `${projectName} · ${membersCount} ${pluralizeRu(membersCount, 'активный', 'активных', 'активных')} и ${invitationsCount} ${pluralizeRu(invitationsCount, 'приглашение', 'приглашения', 'приглашений')}`;
}

function MembersPage() {
  const { projectId } = Route.useParams();

  const projectQuery = useGetProject(projectId);
  const teamQuery = useListTeam(projectId);
  const profileQuery = useGetCurrentProfile();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteRoleOverride, setInviteRoleOverride] =
    useState<AddProjectMemberRequestRole | null>(null);
  const [roleMember, setRoleMember] = useState<ProjectMemberDto | null>(null);
  const [removeMember, setRemoveMember] = useState<ProjectMemberDto | null>(
    null,
  );
  const [invitationToCancel, setInvitationToCancel] =
    useState<ProjectInvitationDto | null>(null);
  const [showSelfRoleHint, setShowSelfRoleHint] = useState(false);

  const project = projectQuery.data;
  const team = teamQuery.data;
  const members = team?.members ?? [];
  const pendingInvitations = (team?.invitations ?? []).filter(
    (invitation) => invitation.status === 'PENDING',
  );
  const currentUserId = profileQuery.data?.id;

  const isArchived = project?.status === 'ARCHIVED';
  const canManage = canManageTeam(project?.myRole) && !isArchived;
  const hasActiveTester =
    team?.hasActiveTester ?? project?.hasActiveTester ?? false;

  const testersCount = members.filter((m) => m.role === 'TESTER').length;
  const teamLeadsCount = members.filter((m) => m.role === 'TEAM_LEAD').length;
  const isLoading = projectQuery.isPending || teamQuery.isPending;

  const projectName = project?.name ?? 'Проект';
  const subtitle = formatMembersSubtitle(
    projectName,
    canManage,
    hasActiveTester,
    members.length,
    pendingInvitations.length,
  );

  return (
    <div className="p-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <nav
              aria-label="Хлебные крошки"
              className="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              {isLoading ? (
                <Skeleton className="h-3.5 w-24" />
              ) : (
                <Link
                  to="/projects/$projectId/bugs"
                  params={{ projectId }}
                  className="hover:text-foreground"
                >
                  {projectName}
                </Link>
              )}
              <span>/</span>
              <span>Участники</span>
            </nav>

            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Участники
            </h1>
            {isLoading ? (
              <Skeleton className="mt-1.5 h-4 w-56" />
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
            )}
          </div>

          {canManage && (
            <Button
              type="button"
              className="shrink-0 gap-2"
              onClick={() => setInviteOpen(true)}
            >
              <UserPlus className="size-4" />
              {hasActiveTester
                ? 'Пригласить участника'
                : 'Пригласить тестировщика'}
            </Button>
          )}
        </header>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Имя</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Роль</TableHead>
                  <TableHead>Статус</TableHead>
                  {canManage && (
                    <TableHead className="pr-6 text-right">Действия</TableHead>
                  )}
                </TableRow>
              </TableHeader>

              <TableBody>
                {isLoading ? (
                  Array.from({ length: 3 }).map((_, index) => (
                    <TableRow key={index}>
                      <TableCell className="pl-6">
                        <div className="flex items-center gap-3">
                          <Skeleton className="size-9 rounded-full" />
                          <Skeleton className="h-4 w-32" />
                        </div>
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-40" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-24" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-16 rounded-full" />
                      </TableCell>
                      {canManage && (
                        <TableCell className="pr-6 text-right">
                          <Skeleton className="ml-auto h-4 w-24" />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <>
                    {members.map((member, index) => {
                      const displayName =
                        member.user?.fullName ??
                        member.user?.email ??
                        'Участник';
                      const isCurrentUser = Boolean(
                        currentUserId && member.user?.id === currentUserId,
                      );

                      const rowKey =
                        member.id ?? member.user?.id ?? `member-${index}`;
                      const isSoleTeamLead =
                        member.role === 'TEAM_LEAD' && teamLeadsCount <= 1;
                      const otherMember = members.find(
                        (m) => m.user?.id !== currentUserId,
                      );
                      const otherMemberName =
                        otherMember?.user?.fullName ??
                        otherMember?.user?.email ??
                        'другого участника';

                      return (
                        <Fragment key={rowKey}>
                          <TableRow>
                            <TableCell className="pl-6">
                              <div className="flex items-center gap-3">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                                  {getInitials(displayName)}
                                </span>
                                <span className="font-medium">
                                  {displayName}
                                </span>
                              </div>
                            </TableCell>

                            <TableCell className="text-muted-foreground">
                              {member.user?.email ?? '—'}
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

                            {canManage && (
                              <TableCell className="pr-6 text-right">
                                {isCurrentUser ? (
                                  <button
                                    type="button"
                                    className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                                    onClick={() =>
                                      setShowSelfRoleHint((prev) => !prev)
                                    }
                                  >
                                    Это вы
                                  </button>
                                ) : (
                                  <div className="flex justify-end gap-2">
                                    <Button
                                      type="button"
                                      variant="link"
                                      size="sm"
                                      className="h-auto px-1 py-0 text-primary"
                                      onClick={() => setRoleMember(member)}
                                    >
                                      Изменить
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="link"
                                      size="sm"
                                      className="h-auto px-1 py-0 text-primary"
                                      onClick={() => setRemoveMember(member)}
                                    >
                                      Исключить
                                    </Button>
                                  </div>
                                )}
                              </TableCell>
                            )}
                          </TableRow>

                          {isCurrentUser && canManage && showSelfRoleHint && (
                            <TableRow className="border-b hover:bg-transparent">
                              <TableCell colSpan={5} className="px-6 py-3">
                                {isSoleTeamLead ? (
                                  <div className="rounded-lg border border-red-200 bg-red-50/70 p-4">
                                    <p className="text-sm font-semibold text-red-700">
                                      Вы — единственный тимлид проекта
                                    </p>
                                    <p className="mt-1 text-sm text-red-700/90">
                                      {otherMember
                                        ? `Если вы смените роль, проект останется без управления. Сначала назначьте другого тимлида — например, ${otherMemberName}.`
                                        : 'Если вы смените роль, проект останется без управления. Сначала пригласите и назначьте другого тимлида.'}
                                    </p>
                                    <div className="mt-3 flex justify-end gap-2">
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                          setShowSelfRoleHint(false)
                                        }
                                      >
                                        Отмена
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        onClick={() => {
                                          setShowSelfRoleHint(false);
                                          if (otherMember) {
                                            setRoleMember(otherMember);
                                          } else {
                                            setInviteRoleOverride('TEAM_LEAD');
                                            setInviteOpen(true);
                                          }
                                        }}
                                      >
                                        Назначить тимлида
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4">
                                    <p className="text-sm font-semibold text-blue-700">
                                      Свою роль изменить нельзя
                                    </p>
                                    <p className="mt-1 text-sm text-blue-700/90">
                                      Роль назначает другой тимлид проекта. Вы
                                      можете менять роли остальных участников и
                                      приглашать новых.
                                    </p>
                                    <div className="mt-3 flex justify-end">
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                          setShowSelfRoleHint(false)
                                        }
                                      >
                                        Понятно
                                      </Button>
                                    </div>
                                  </div>
                                )}
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      );
                    })}

                    {pendingInvitations.map((invitation, index) => (
                      <TableRow key={invitation.id ?? `invitation-${index}`}>
                        <TableCell className="pl-6">
                          <div className="flex items-center gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-xs font-semibold text-amber-700">
                              {getInitials(invitation.email)}
                            </span>
                            <span className="font-medium text-muted-foreground">
                              Приглашение
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="text-muted-foreground">
                          {invitation.email ?? '—'}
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
                            Приглашён
                          </Badge>
                        </TableCell>

                        {canManage && (
                          <TableCell className="pr-6 text-right">
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              className="h-auto px-1 py-0 text-primary"
                              disabled={!invitation.id}
                              onClick={() => setInvitationToCancel(invitation)}
                            >
                              Отменить
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {!isLoading &&
          (!canManage ? (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              Изменять состав команды может только тимлид проекта. Вы можете
              просматривать участников и их роли.
            </div>
          ) : !hasActiveTester ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Нет активного тестировщика: создание багов недоступно. Пригласите
              тестировщика, чтобы активировать проект.
            </div>
          ) : (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              В проекте минимум один тимлид и один тестировщик. Свою роль меняет
              другой тимлид.
            </div>
          ))}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Роли действуют только в этом проекте
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {ROLE_DESCRIPTIONS.map((item) => (
                <div key={item.title} className="space-y-1">
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <InviteMemberDialog
        projectId={projectId}
        open={inviteOpen}
        defaultRole={
          inviteRoleOverride ?? (hasActiveTester ? 'DEVELOPER' : 'TESTER')
        }
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (!open) {
            setInviteRoleOverride(null);
          }
        }}
      />

      <CancelInvitationDialog
        projectId={projectId}
        invitation={invitationToCancel}
        onOpenChange={(open) => {
          if (!open) {
            setInvitationToCancel(null);
          }
        }}
      />

      <ChangeRoleDialog
        projectId={projectId}
        member={roleMember}
        testersCount={testersCount}
        teamLeadsCount={teamLeadsCount}
        onOpenChange={(open) => {
          if (!open) {
            setRoleMember(null);
          }
        }}
      />

      <RemoveMemberDialog
        projectId={projectId}
        member={removeMember}
        testersCount={testersCount}
        teamLeadsCount={teamLeadsCount}
        onOpenChange={(open) => {
          if (!open) {
            setRemoveMember(null);
          }
        }}
      />
    </div>
  );
}
