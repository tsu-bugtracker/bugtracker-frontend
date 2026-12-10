import { useEffect, useRef, useState } from 'react';
import { Client, type StompSubscription } from '@stomp/stompjs';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
  NotificationItemDto,
  PagedNotificationResponse,
} from '@/api/generated/model';
import { API_BASE_URL } from '@/api/http';
import { useAuthStore } from '@/store/auth-store';

interface ProjectEventPayload {
  eventType?: string;
  projectId?: string;
  bugId?: string;
}

function buildWsUrl(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/, '');
  if (normalized.startsWith('https://')) {
    return `${normalized.replace(/^https:\/\//, 'wss://')}/ws`;
  }
  if (normalized.startsWith('http://')) {
    return `${normalized.replace(/^http:\/\//, 'ws://')}/ws`;
  }
  return `${normalized}/ws`;
}

/**
 * Connects to backend STOMP WebSocket for real-time notifications and project cache invalidation.
 */
export function useRealtimeNotifications(projectId?: string) {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const clientRef = useRef<Client | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!accessToken) {
      setConnected(false);
      return;
    }

    const notificationTimers = new Set<ReturnType<typeof setTimeout>>();

    const client = new Client({
      brokerURL: buildWsUrl(API_BASE_URL),
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      beforeConnect: () => {
        const latestToken = useAuthStore.getState().accessToken;
        client.connectHeaders = latestToken
          ? { Authorization: `Bearer ${latestToken}` }
          : {};
      },
      onConnect: () => {
        setConnected(true);
        client.subscribe('/user/queue/notifications', (message) => {
          try {
            const payload = JSON.parse(message.body) as NotificationItemDto;
            queryClient.setQueriesData<PagedNotificationResponse>(
              { queryKey: ['/api/v1/notifications'] },
              (old) => {
                if (!old) {
                  return old;
                }
                const existingItems = old.items ?? [];
                if (
                  payload.id &&
                  existingItems.some((item) => item.id === payload.id)
                ) {
                  return old;
                }
                const isFirstPage = old.page === 0 || old.page === undefined;
                const nextItems = isFirstPage
                  ? [payload, ...existingItems].slice(
                      0,
                      old.size ?? existingItems.length + 1,
                    )
                  : existingItems;
                return {
                  ...old,
                  items: nextItems,
                  totalElements: (old.totalElements ?? 0) + 1,
                  unreadCount: (old.unreadCount ?? 0) + (payload.read ? 0 : 1),
                };
              },
            );
            if (payload.eventType === 'PROJECT_INVITED') {
              void queryClient.invalidateQueries({
                queryKey: ['/api/v1/projects'],
              });
            }
            // Re-sync with server after backend REQUIRES_NEW transaction commits.
            const timerId = setTimeout(() => {
              notificationTimers.delete(timerId);
              void queryClient.invalidateQueries({
                queryKey: ['/api/v1/notifications'],
                refetchType: 'all',
              });
            }, 2500);
            notificationTimers.add(timerId);
            if (payload.title) {
              toast.info(payload.title, {
                description: payload.message || undefined,
              });
            }
          } catch {
            // Ignore malformed notification frames
          }
        });
      },
      onDisconnect: () => {
        setConnected(false);
      },
      onWebSocketClose: () => {
        setConnected(false);
      },
    });

    clientRef.current = client;
    client.activate();

    return () => {
      for (const timerId of notificationTimers) {
        clearTimeout(timerId);
      }
      notificationTimers.clear();
      clientRef.current = null;
      setConnected(false);
      void client.deactivate();
    };
  }, [accessToken, queryClient]);

  useEffect(() => {
    const client = clientRef.current;
    if (!connected || !client?.connected || !projectId) {
      return;
    }

    const timers = new Set<ReturnType<typeof setTimeout>>();

    const invalidateBugQueries = (bugId: string) => {
      const bugPrefix = `/api/v1/bugs/${bugId}`;
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const first = query.queryKey[0];
          return typeof first === 'string' && first.startsWith(bugPrefix);
        },
      });
    };

    const subscription: StompSubscription = client.subscribe(
      `/topic/projects/${projectId}/events`,
      (message) => {
        try {
          const payload = JSON.parse(message.body) as ProjectEventPayload;
          void queryClient.invalidateQueries({
            queryKey: [`/api/v1/projects/${projectId}/bugs`],
          });
          void queryClient.invalidateQueries({
            queryKey: [`/api/v1/projects/${projectId}/backlog`],
          });
          void queryClient.invalidateQueries({
            queryKey: [`/api/v1/projects/${projectId}/releases`],
          });
          void queryClient.invalidateQueries({
            queryKey: ['/api/v1/projects'],
          });
          if (
            payload.eventType === 'RELEASE_PUBLISHED' ||
            payload.eventType === 'BUG_STATUS_CHANGED' ||
            payload.eventType === 'BUG_CREATED' ||
            payload.eventType === 'BUG_ASSIGNED'
          ) {
            void queryClient.invalidateQueries({
              predicate: (query) => {
                const first = query.queryKey[0];
                return (
                  typeof first === 'string' &&
                  first.startsWith('/api/v1/releases/')
                );
              },
            });
          }
          if (payload.eventType === 'PROJECT_INVITED') {
            void queryClient.invalidateQueries({
              queryKey: [`/api/v1/projects/${projectId}/invitations`],
            });
            void queryClient.invalidateQueries({
              queryKey: [`/api/v1/projects/${projectId}/members`],
            });
          }
          if (
            payload.eventType === 'BUG_CREATED' ||
            payload.eventType === 'BUG_ASSIGNED' ||
            payload.eventType === 'BUG_STATUS_CHANGED' ||
            payload.eventType === 'RELEASE_PUBLISHED'
          ) {
            void queryClient.invalidateQueries({
              queryKey: [`/api/v1/projects/${projectId}/dashboard`],
            });
            void queryClient.invalidateQueries({
              queryKey: [`/api/v1/projects/${projectId}/metrics`],
            });
            void queryClient.invalidateQueries({
              queryKey: [`/api/v1/projects/${projectId}/reports`],
            });
          }
          if (payload.bugId) {
            const targetBugId = payload.bugId;
            invalidateBugQueries(targetBugId);
            if (payload.eventType === 'BUG_COMMENTED') {
              // Attachments are uploaded right after comment creation, so re-invalidate once more.
              const timerId = setTimeout(() => {
                timers.delete(timerId);
                invalidateBugQueries(targetBugId);
              }, 1500);
              timers.add(timerId);
            }
          }
        } catch {
          // Ignore malformed project event frames
        }
      },
    );

    return () => {
      for (const timerId of timers) {
        clearTimeout(timerId);
      }
      timers.clear();
      subscription.unsubscribe();
    };
  }, [connected, projectId, queryClient]);
}
