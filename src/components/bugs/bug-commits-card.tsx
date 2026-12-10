import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Code2, ExternalLink, Link2, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetBugHistoryQueryKey,
  getGetBugQueryKey,
} from '@/api/generated/bugs/bugs';
import {
  useLinkBugCommit,
  useUnlinkBugCommit,
} from '@/api/generated/git-integration/git-integration';
import type { LinkedCommitDto } from '@/api/generated/model';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseApiError } from '@/lib/api-error';
import { formatShortDateTime, parseMergeRequestLabel } from '@/lib/bug-ui';

interface BugCommitsCardProps {
  bugId: string;
  commits: LinkedCommitDto[];
  canManageCommits: boolean;
}

export function BugCommitsCard({
  bugId,
  commits,
  canManageCommits,
}: BugCommitsCardProps) {
  const queryClient = useQueryClient();
  const linkMutation = useLinkBugCommit();
  const unlinkMutation = useUnlinkBugCommit();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [commitHash, setCommitHash] = useState('');
  const [mergeRequestUrl, setMergeRequestUrl] = useState('');
  const [serverError, setServerError] = useState<string | null>(null);

  const handleLinkSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedHash = commitHash.trim();
    const trimmedUrl = mergeRequestUrl.trim();
    if (!trimmedHash && !trimmedUrl) {
      setServerError('Укажите хэш коммита или ссылку на Merge Request');
      return;
    }

    setServerError(null);
    try {
      await linkMutation.mutateAsync({
        bugId,
        data: {
          commitHash: trimmedHash || undefined,
          mergeRequestUrl: trimmedUrl || undefined,
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bugId) }),
        queryClient.invalidateQueries({
          queryKey: getGetBugHistoryQueryKey(bugId),
        }),
      ]);
      toast.success('Коммит или MR привязан');
      setCommitHash('');
      setMergeRequestUrl('');
      setDialogOpen(false);
    } catch (error) {
      setServerError(
        parseApiError(error).message || 'Не удалось привязать коммит или MR',
      );
    }
  };

  const handleUnlink = async (commitLinkId?: string) => {
    if (!commitLinkId) {
      return;
    }
    try {
      await unlinkMutation.mutateAsync({ bugId, commitLinkId });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bugId) }),
        queryClient.invalidateQueries({
          queryKey: getGetBugHistoryQueryKey(bugId),
        }),
      ]);
      toast.success('Связь с коммитом удалена');
    } catch (error) {
      toast.error(parseApiError(error).message || 'Не удалось отвязать коммит');
    }
  };

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">Коммиты и MR</CardTitle>
        {canManageCommits && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setServerError(null);
              setDialogOpen(true);
            }}
          >
            <Link2 className="size-3.5" />
            Привязать
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3.5">
        {commits.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Коммиты и MR ещё не привязаны.
          </p>
        ) : (
          <>
            <Badge
              variant="outline"
              className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700"
            >
              <CheckCircle2 className="size-3.5" />
              Проверено в репозитории
            </Badge>

            <div className="space-y-3">
              {commits.map((commit) => {
                const isMr =
                  commit.type === 'MERGE_REQUEST' ||
                  Boolean(commit.mergeRequestUrl);
                const shortHash = commit.commitHash
                  ? commit.commitHash.slice(0, 7)
                  : null;
                const heading = isMr
                  ? parseMergeRequestLabel(commit.mergeRequestUrl)
                  : `Коммит ${shortHash ?? ''}`;

                return (
                  <div
                    key={
                      commit.id ?? commit.commitHash ?? commit.mergeRequestUrl
                    }
                    className="space-y-2 rounded-md border p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <Code2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-medium">{heading}</p>
                          {commit.mergeRequestUrl && (
                            <a
                              href={commit.mergeRequestUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="block truncate text-xs text-primary hover:underline"
                            >
                              {commit.mergeRequestUrl}
                            </a>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {[
                              shortHash ? `Коммит ${shortHash}` : null,
                              commit.authorName,
                              commit.committedAt
                                ? formatShortDateTime(commit.committedAt)
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>
                      {canManageCommits && commit.id && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={unlinkMutation.isPending}
                          onClick={() => handleUnlink(commit.id)}
                          aria-label="Отвязать коммит"
                        >
                          <Unlink className="size-4 text-muted-foreground hover:text-destructive" />
                        </Button>
                      )}
                    </div>

                    {commit.mergeRequestUrl && (
                      <Button asChild variant="outline" size="sm">
                        <a
                          href={commit.mergeRequestUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Открыть MR
                          <ExternalLink className="size-3.5" />
                        </a>
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="gap-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Привязать коммит или MR</DialogTitle>
            <DialogDescription>
              Укажите хэш коммита или ссылку на Merge Request из подключённого
              репозитория.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleLinkSubmit} className="space-y-4">
            {serverError && (
              <Alert variant="destructive">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="commit-hash-input">Хэш коммита</Label>
              <Input
                id="commit-hash-input"
                value={commitHash}
                onChange={(event) => setCommitHash(event.target.value)}
                placeholder="15f3a2c..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="mr-url-input">Ссылка на Merge Request</Label>
              <Input
                id="mr-url-input"
                value={mergeRequestUrl}
                onChange={(event) => setMergeRequestUrl(event.target.value)}
                placeholder="https://github.com/org/repo/pull/42"
              />
            </div>
            <DialogFooter className="border-t pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Отмена
              </Button>
              <Button type="submit" disabled={linkMutation.isPending}>
                {linkMutation.isPending ? 'Проверка…' : 'Привязать'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
