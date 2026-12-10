import { useState } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import {
  getListUsersQueryKey,
  useBlockUser,
  useDeactivateUser,
  useListAuditLogs,
  useListUsers,
  useTriggerPasswordReset,
  useUnblockUser,
  useUpdateAdminRole,
  useVerifyUserEmail,
} from '@/api/generated/admin/admin';
import type { AdminUserSummaryDtoStatus } from '@/api/generated/model';
import { useGetCurrentProfile } from '@/api/generated/profile/profile';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { parseApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/bug-ui';

export const Route = createFileRoute('/_authenticated/admin/')({
  component: AdminPage,
});

const STATUS_LABELS: Record<AdminUserSummaryDtoStatus, string> = {
  ACTIVE: 'Активен',
  BLOCKED: 'Заблокирован',
  DEACTIVATED: 'Деактивирован',
};

function AdminPage() {
  const queryClient = useQueryClient();
  const profileQuery = useGetCurrentProfile();
  const profile = profileQuery.data;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [usersPage, setUsersPage] = useState(0);
  const [auditPage, setAuditPage] = useState(0);

  const isAdmin = Boolean(profile?.isAdmin);

  const usersQuery = useListUsers(
    {
      search: search.trim() || undefined,
      status:
        statusFilter === 'ALL'
          ? undefined
          : (statusFilter as AdminUserSummaryDtoStatus),
      page: usersPage,
      size: 20,
    },
    { query: { enabled: isAdmin } },
  );

  const auditQuery = useListAuditLogs(
    { page: auditPage, size: 20 },
    { query: { enabled: isAdmin } },
  );

  const blockUser = useBlockUser();
  const unblockUser = useUnblockUser();
  const deactivateUser = useDeactivateUser();
  const verifyEmail = useVerifyUserEmail();
  const triggerReset = useTriggerPasswordReset();
  const updateAdminRole = useUpdateAdminRole();

  const runUserAction = async (action: () => Promise<unknown>, msg: string) => {
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      toast.success(msg);
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  if (profileQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">Доступ ограничен</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Раздел администрирования доступен только системным
              администраторам.
            </p>
            <Button asChild variant="outline">
              <Link to="/projects">К списку проектов</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const users = usersQuery.data?.items ?? [];
  const usersTotalPages = usersQuery.data?.totalPages ?? 1;
  const auditLogs = auditQuery.data?.items ?? [];
  const auditTotalPages = auditQuery.data?.totalPages ?? 1;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Администрирование</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Управление пользователями системы и журнал аудита действий.
        </p>
      </div>

      <Tabs defaultValue="users" className="space-y-4">
        <TabsList>
          <TabsTrigger value="users">Пользователи</TabsTrigger>
          <TabsTrigger value="audit">Журнал аудита</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setUsersPage(0);
              }}
              placeholder="Поиск по имени или email..."
              className="max-w-xs"
            />
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value);
                setUsersPage(0);
              }}
            >
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Все статусы</SelectItem>
                <SelectItem value="ACTIVE">Активные</SelectItem>
                <SelectItem value="BLOCKED">Заблокированные</SelectItem>
                <SelectItem value="DEACTIVATED">Деактивированные</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {usersQuery.isLoading ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : usersQuery.isError ? (
            <Alert variant="destructive">
              <AlertDescription>
                {parseApiError(usersQuery.error).message}
              </AlertDescription>
            </Alert>
          ) : (
            <Card className="gap-0 py-0">
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                      <th className="px-6 py-3">Пользователь</th>
                      <th className="px-4 py-3">Статус</th>
                      <th className="px-4 py-3">Роль</th>
                      <th className="px-4 py-3">Проектов</th>
                      <th className="px-6 py-3 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {users.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-6 py-8 text-center text-sm text-muted-foreground"
                        >
                          Пользователи не найдены.
                        </td>
                      </tr>
                    ) : (
                      users.map((user) => {
                        const isSelf = user.id === profile?.id;
                        const status = user.status ?? 'ACTIVE';
                        return (
                          <tr key={user.id}>
                            <td className="px-6 py-3.5">
                              <p className="font-medium">
                                {user.fullName ?? 'Без имени'}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {user.email}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <Badge variant="outline">
                                {STATUS_LABELS[status]}
                              </Badge>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              {user.isAdmin ? (
                                <Badge variant="secondary">Админ</Badge>
                              ) : (
                                <Badge variant="outline">Пользователь</Badge>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              {user.projectsCount ?? 0}
                            </td>
                            <td className="px-6 py-3.5 text-right whitespace-nowrap">
                              {user.id && !isSelf ? (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      type="button"
                                      size="icon-sm"
                                      variant="ghost"
                                      aria-label="Действия с пользователем"
                                    >
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    {status === 'BLOCKED' ? (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          user.id &&
                                          void runUserAction(
                                            () =>
                                              unblockUser.mutateAsync({
                                                userId: user.id!,
                                              }),
                                            'Пользователь разблокирован',
                                          )
                                        }
                                      >
                                        Разблокировать
                                      </DropdownMenuItem>
                                    ) : status !== 'DEACTIVATED' ? (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          user.id &&
                                          void runUserAction(
                                            () =>
                                              blockUser.mutateAsync({
                                                userId: user.id!,
                                              }),
                                            'Пользователь заблокирован',
                                          )
                                        }
                                      >
                                        Заблокировать
                                      </DropdownMenuItem>
                                    ) : null}

                                    {!user.emailVerified ? (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          user.id &&
                                          void runUserAction(
                                            () =>
                                              verifyEmail.mutateAsync({
                                                userId: user.id!,
                                              }),
                                            'Email подтверждён',
                                          )
                                        }
                                      >
                                        Подтвердить email
                                      </DropdownMenuItem>
                                    ) : null}

                                    <DropdownMenuItem
                                      onClick={() =>
                                        user.id &&
                                        void runUserAction(
                                          () =>
                                            updateAdminRole.mutateAsync({
                                              userId: user.id!,
                                              data: { isAdmin: !user.isAdmin },
                                            }),
                                          'Права администратора обновлены',
                                        )
                                      }
                                    >
                                      {user.isAdmin
                                        ? 'Снять права админа'
                                        : 'Сделать админом'}
                                    </DropdownMenuItem>

                                    <DropdownMenuItem
                                      onClick={() =>
                                        user.id &&
                                        void runUserAction(
                                          () =>
                                            triggerReset.mutateAsync({
                                              userId: user.id!,
                                            }),
                                          'Сброс пароля инициирован',
                                        )
                                      }
                                    >
                                      Сбросить пароль
                                    </DropdownMenuItem>

                                    {status !== 'DEACTIVATED' ? (
                                      <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                          className="text-destructive focus:text-destructive"
                                          onClick={() =>
                                            user.id &&
                                            void runUserAction(
                                              () =>
                                                deactivateUser.mutateAsync({
                                                  userId: user.id!,
                                                }),
                                              'Пользователь деактивирован',
                                            )
                                          }
                                        >
                                          Деактивировать
                                        </DropdownMenuItem>
                                      </>
                                    ) : null}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  Текущий аккаунт
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {usersTotalPages > 1 ? (
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={usersPage === 0}
                onClick={() => setUsersPage((p) => Math.max(p - 1, 0))}
              >
                Назад
              </Button>
              <span className="text-xs text-muted-foreground">
                Стр. {usersPage + 1} из {usersTotalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={usersPage + 1 >= usersTotalPages}
                onClick={() => setUsersPage((p) => p + 1)}
              >
                Вперёд
              </Button>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="audit" className="space-y-4">
          {auditQuery.isLoading ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : auditQuery.isError ? (
            <Alert variant="destructive">
              <AlertDescription>
                {parseApiError(auditQuery.error).message}
              </AlertDescription>
            </Alert>
          ) : (
            <Card className="gap-0 py-0">
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                      <th className="px-6 py-3">Дата</th>
                      <th className="px-4 py-3">Актор</th>
                      <th className="px-4 py-3">Действие</th>
                      <th className="px-6 py-3">Объект</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {auditLogs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="px-6 py-3 whitespace-nowrap text-muted-foreground">
                          {formatDateTime(entry.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          {entry.actor?.fullName ?? entry.actor?.email ?? '—'}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {entry.action ?? '—'}
                        </td>
                        <td className="px-6 py-3 text-xs text-muted-foreground">
                          {entry.targetType ?? ''} {entry.targetId ?? ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {auditTotalPages > 1 ? (
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={auditPage === 0}
                onClick={() => setAuditPage((p) => Math.max(p - 1, 0))}
              >
                Назад
              </Button>
              <span className="text-xs text-muted-foreground">
                Стр. {auditPage + 1} из {auditTotalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={auditPage + 1 >= auditTotalPages}
                onClick={() => setAuditPage((p) => p + 1)}
              >
                Вперёд
              </Button>
            </div>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
