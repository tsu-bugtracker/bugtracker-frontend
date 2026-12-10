import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Unplug } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetGitIntegrationQueryKey,
  getListProjectGitCommitsQueryKey,
  useDisconnectGitIntegration,
  useGetGitIntegration,
  useListProjectGitCommits,
  useSyncGitCommits,
  useUpsertGitIntegration,
} from '@/api/generated/git-integration/git-integration';
import type { UpsertGitIntegrationRequestProvider } from '@/api/generated/model';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { parseApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/bug-ui';

interface ProjectGitTabProps {
  projectId: string;
  readOnly: boolean;
  canSync: boolean;
}

export function ProjectGitTab({
  projectId,
  readOnly,
  canSync,
}: ProjectGitTabProps) {
  const queryClient = useQueryClient();
  const integrationQuery = useGetGitIntegration(projectId);
  const commitsQuery = useListProjectGitCommits(projectId, {
    page: 0,
    size: 20,
  });

  const upsertMutation = useUpsertGitIntegration();
  const disconnectMutation = useDisconnectGitIntegration();
  const syncMutation = useSyncGitCommits();

  const integration = integrationQuery.data;
  const commits = commitsQuery.data?.items ?? [];

  const [provider, setProvider] =
    useState<UpsertGitIntegrationRequestProvider>('GITHUB');
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [defaultBranch, setDefaultBranch] = useState('main');
  const [accessToken, setAccessToken] = useState('');

  useEffect(() => {
    if (!integration) {
      return;
    }
    setProvider(integration.provider ?? 'GITHUB');
    setRepositoryUrl(integration.repositoryUrl ?? '');
    setDefaultBranch(integration.defaultBranch ?? 'main');
  }, [integration]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedUrl = repositoryUrl.trim();
    if (!trimmedUrl) {
      toast.error('Укажите URL репозитория');
      return;
    }
    try {
      await upsertMutation.mutateAsync({
        projectId,
        data: {
          provider,
          repositoryUrl: trimmedUrl,
          defaultBranch: defaultBranch.trim() || undefined,
          accessToken: accessToken.trim() || undefined,
        },
      });
      await queryClient.invalidateQueries({
        queryKey: getGetGitIntegrationQueryKey(projectId),
      });
      setAccessToken('');
      toast.success('Настройки Git сохранены');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleSync = async () => {
    try {
      const result = await syncMutation.mutateAsync({
        projectId,
        data: {},
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getGetGitIntegrationQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListProjectGitCommitsQueryKey(projectId),
        }),
      ]);
      toast.success(
        `Синхронизация завершена: коммитов ${result.syncedCommitsCount ?? 0}, MR ${result.syncedMergeRequestsCount ?? 0}`,
      );
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleDisconnect = async () => {
    try {
      await disconnectMutation.mutateAsync({ projectId });
      await queryClient.invalidateQueries({
        queryKey: getGetGitIntegrationQueryKey(projectId),
      });
      toast.success('Git-интеграция отключена');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  if (integrationQuery.isLoading) {
    return <Skeleton className="h-56 w-full rounded-xl" />;
  }

  return (
    <div className="space-y-6">
      <Card className="gap-4 py-5">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">Подключение репозитория</CardTitle>
            <Badge
              variant="outline"
              className={
                integration?.connected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }
            >
              {integration?.connected ? 'Подключён' : 'Не подключён'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {integration?.lastSyncedAt ? (
            <p className="text-xs text-muted-foreground">
              Последняя синхронизация:{' '}
              {formatDateTime(integration.lastSyncedAt)}
            </p>
          ) : null}

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Провайдер</Label>
                <Select
                  value={provider}
                  disabled={readOnly}
                  onValueChange={(value) =>
                    setProvider(value as UpsertGitIntegrationRequestProvider)
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GITHUB">GitHub</SelectItem>
                    <SelectItem value="GITLAB">GitLab</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="git-branch">Ветка по умолчанию</Label>
                <Input
                  id="git-branch"
                  value={defaultBranch}
                  disabled={readOnly}
                  onChange={(event) => setDefaultBranch(event.target.value)}
                  placeholder="main"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="git-url">URL репозитория</Label>
              <Input
                id="git-url"
                value={repositoryUrl}
                disabled={readOnly}
                onChange={(event) => setRepositoryUrl(event.target.value)}
                placeholder="https://github.com/org/repo"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="git-token">
                Access Token{' '}
                {integration?.hasAccessToken ? '(установлен)' : '(опционально)'}
              </Label>
              <Input
                id="git-token"
                type="password"
                value={accessToken}
                disabled={readOnly}
                onChange={(event) => setAccessToken(event.target.value)}
                placeholder="Оставьте пустым, чтобы не менять"
              />
            </div>

            {!readOnly ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={upsertMutation.isPending}>
                  {upsertMutation.isPending ? 'Сохранение...' : 'Сохранить'}
                </Button>
                {integration?.connected ? (
                  <>
                    {canSync ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void handleSync()}
                        disabled={syncMutation.isPending}
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        {syncMutation.isPending
                          ? 'Синхронизация...'
                          : 'Синхронизировать'}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => void handleDisconnect()}
                      disabled={disconnectMutation.isPending}
                    >
                      <Unplug className="mr-1.5 h-3.5 w-3.5" />
                      Отключить
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}
            {integration?.connected && !canSync && !readOnly ? (
              <p className="text-xs text-muted-foreground">
                Синхронизация коммитов доступна разработчику проекта.
              </p>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle className="text-base">
            Синхронизированные коммиты ({commits.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {commits.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Коммиты ещё не синхронизированы.
            </p>
          ) : (
            <div className="divide-y text-sm">
              {commits.map((commit) => (
                <div
                  key={`${commit.commitHash}-${commit.mergeRequestUrl}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate font-medium">
                      {commit.title || commit.commitHash || 'Без описания'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {commit.authorName ?? 'Автор неизвестен'} ·{' '}
                      {commit.commitHash?.slice(0, 7) ?? 'MR'}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatDateTime(commit.committedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
