import { useState } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  getListNotificationsQueryKey,
  getListSubscriptionsQueryKey,
  useDeleteSubscription,
  useListNotifications,
  useListSubscriptions,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '@/api/generated/notifications/notifications';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { parseApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/bug-ui';

export const Route = createFileRoute('/_authenticated/notifications')({
  component: NotificationsPage,
});

function NotificationsPage() {
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(0);

  const notificationsQuery = useListNotifications({
    unreadOnly,
    page,
    size: 20,
  });
  const subscriptionsQuery = useListSubscriptions();

  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const deleteSubscription = useDeleteSubscription();

  const items = notificationsQuery.data?.items ?? [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const totalPages = notificationsQuery.data?.totalPages ?? 1;
  const subscriptions = subscriptionsQuery.data ?? [];

  const handleMarkRead = async (notificationId: string) => {
    try {
      await markRead.mutateAsync({ notificationId });
      await queryClient.invalidateQueries({
        queryKey: getListNotificationsQueryKey(),
      });
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllRead.mutateAsync();
      await queryClient.invalidateQueries({
        queryKey: getListNotificationsQueryKey(),
      });
      toast.success('Все уведомления отмечены прочитанными');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleUnsubscribe = async (subscriptionId: string) => {
    try {
      await deleteSubscription.mutateAsync({ subscriptionId });
      await queryClient.invalidateQueries({
        queryKey: getListSubscriptionsQueryKey(),
      });
      toast.success('Подписка удалена');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Уведомления</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Лента событий по проектам, багам и вашим подпискам.
          </p>
        </div>
        {unreadCount > 0 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleMarkAllRead()}
            disabled={markAllRead.isPending}
          >
            <CheckCheck className="mr-1.5 h-4 w-4" />
            Отметить все прочитанными
          </Button>
        ) : null}
      </div>

      <Tabs defaultValue="feed" className="space-y-4">
        <TabsList>
          <TabsTrigger value="feed">
            Лента {unreadCount > 0 ? `(${unreadCount})` : ''}
          </TabsTrigger>
          <TabsTrigger value="subscriptions">
            Подписки ({subscriptions.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="feed" className="space-y-4">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={!unreadOnly ? 'default' : 'outline'}
              onClick={() => {
                setUnreadOnly(false);
                setPage(0);
              }}
            >
              Все
            </Button>
            <Button
              type="button"
              size="sm"
              variant={unreadOnly ? 'default' : 'outline'}
              onClick={() => {
                setUnreadOnly(true);
                setPage(0);
              }}
            >
              Непрочитанные
            </Button>
          </div>

          {notificationsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full rounded-xl" />
              <Skeleton className="h-20 w-full rounded-xl" />
            </div>
          ) : notificationsQuery.isError ? (
            <Alert variant="destructive">
              <AlertDescription>
                {parseApiError(notificationsQuery.error).message}
              </AlertDescription>
            </Alert>
          ) : items.length === 0 ? (
            <Card className="gap-4 py-5">
              <CardContent className="flex flex-col items-center py-8 text-center">
                <Bell className="h-8 w-8 text-muted-foreground/60" />
                <p className="mt-3 text-sm font-medium">Уведомлений нет</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {unreadOnly
                    ? 'Все уведомления уже прочитаны.'
                    : 'Здесь появятся события по вашим проектам и багам.'}
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card className="gap-0 py-0">
              <CardContent className="divide-y p-0">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={`flex flex-wrap items-start justify-between gap-4 px-6 py-4 ${
                      !item.read ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        {!item.read ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                        ) : null}
                        <p className="text-sm font-semibold">{item.title}</p>
                      </div>
                      {item.message ? (
                        <p className="text-sm text-muted-foreground">
                          {item.message}
                        </p>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
                        <span>{formatDateTime(item.createdAt)}</span>
                        {item.projectId && item.bugId ? (
                          <Link
                            to="/projects/$projectId/bugs/$bugId"
                            params={{
                              projectId: item.projectId,
                              bugId: item.bugId,
                            }}
                            className="font-medium text-primary hover:underline"
                          >
                            Открыть баг
                          </Link>
                        ) : item.projectId ? (
                          <Link
                            to="/projects/$projectId/bugs"
                            params={{ projectId: item.projectId }}
                            className="font-medium text-primary hover:underline"
                          >
                            Открыть проект
                          </Link>
                        ) : null}
                      </div>
                    </div>

                    {!item.read && item.id ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => item.id && void handleMarkRead(item.id)}
                        disabled={markRead.isPending}
                      >
                        <Check className="mr-1 h-3.5 w-3.5" />
                        Отметить прочитанным
                      </Button>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {totalPages > 1 ? (
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page === 0}
                onClick={() => setPage((prev) => Math.max(prev - 1, 0))}
              >
                Назад
              </Button>
              <span className="text-xs text-muted-foreground">
                Стр. {page + 1} из {totalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((prev) => prev + 1)}
              >
                Вперёд
              </Button>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="subscriptions">
          {subscriptionsQuery.isLoading ? (
            <Skeleton className="h-40 w-full rounded-xl" />
          ) : subscriptions.length === 0 ? (
            <Card className="gap-4 py-5">
              <CardContent className="py-6 text-center text-sm text-muted-foreground">
                Активных подписок нет.
              </CardContent>
            </Card>
          ) : (
            <Card className="gap-0 py-0">
              <CardContent className="divide-y p-0">
                {subscriptions.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-4 px-6 py-3.5 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <Badge variant="outline">
                        {sub.targetType === 'BUG' ? 'Баг' : 'Проект'}
                      </Badge>
                      {sub.targetType === 'PROJECT' && sub.targetId ? (
                        <Link
                          to="/projects/$projectId/bugs"
                          params={{ projectId: sub.targetId }}
                          className="font-mono text-xs text-primary hover:underline"
                        >
                          {sub.targetId}
                        </Link>
                      ) : (
                        <span className="font-mono text-xs text-muted-foreground">
                          {sub.targetId}
                        </span>
                      )}
                    </div>
                    {sub.id ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => sub.id && void handleUnsubscribe(sub.id)}
                        disabled={deleteSubscription.isPending}
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Отписаться
                      </Button>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
