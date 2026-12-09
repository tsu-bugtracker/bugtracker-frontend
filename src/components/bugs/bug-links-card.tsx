import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Plus, Search, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetBugQueryKey,
  useLinkBugs,
  useListProjectBugs,
  useUnlinkBugs,
} from '@/api/generated/bugs/bugs';
import type { BugLinkDto, BugLinkDtoLinkType } from '@/api/generated/model';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { parseApiError } from '@/lib/api-error';
import {
  BUG_LINK_TYPE_BADGE_CLASS,
  BUG_LINK_TYPE_LABELS_RU,
} from '@/lib/bug-ui';
import { cn } from '@/lib/utils';

interface BugLinksCardProps {
  projectId: string;
  bugId: string;
  links: BugLinkDto[];
  canManageLinks: boolean;
}

export function BugLinksCard({
  projectId,
  bugId,
  links,
  canManageLinks,
}: BugLinksCardProps) {
  const queryClient = useQueryClient();
  const linkMutation = useLinkBugs();
  const unlinkMutation = useUnlinkBugs();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedBugId, setSelectedBugId] = useState<string | null>(null);
  const [linkType, setLinkType] = useState<BugLinkDtoLinkType>('RELATES_TO');
  const [serverError, setServerError] = useState<string | null>(null);

  const searchBugsQuery = useListProjectBugs(
    projectId,
    { search: search.trim() || undefined, page: 0, size: 15 },
    { query: { enabled: dialogOpen } },
  );

  const existingTargets = new Set(
    links.map((item) => item.targetBugId).filter(Boolean),
  );
  const candidates = (searchBugsQuery.data?.items ?? []).filter(
    (item) => item.id && item.id !== bugId && !existingTargets.has(item.id),
  );

  const handleLinkSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedBugId) {
      setServerError('Выберите баг из списка');
      return;
    }

    setServerError(null);
    try {
      await linkMutation.mutateAsync({
        bugId,
        data: {
          targetBugId: selectedBugId,
          linkType,
        },
      });
      await queryClient.invalidateQueries({
        queryKey: getGetBugQueryKey(bugId),
      });
      toast.success('Связь добавлена');
      setSelectedBugId(null);
      setSearch('');
      setDialogOpen(false);
    } catch (error) {
      setServerError(
        parseApiError(error).message || 'Не удалось добавить связь',
      );
    }
  };

  const handleUnlink = async (linkId?: string) => {
    if (!linkId) {
      return;
    }
    try {
      await unlinkMutation.mutateAsync({ bugId, linkId });
      await queryClient.invalidateQueries({
        queryKey: getGetBugQueryKey(bugId),
      });
      toast.success('Связь удалена');
    } catch (error) {
      toast.error(parseApiError(error).message || 'Не удалось удалить связь');
    }
  };

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">Связанные баги</CardTitle>
        {canManageLinks && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setServerError(null);
              setSelectedBugId(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-3.5" />
            Добавить связь
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {links.length === 0 ? (
          <p className="text-sm text-muted-foreground">Связанных багов нет.</p>
        ) : (
          <div className="divide-y">
            {links.map((link) => (
              <div
                key={link.id ?? `${link.targetBugId}-${link.linkType}`}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  {link.targetBugId ? (
                    <Link
                      to="/projects/$projectId/bugs/$bugId"
                      params={{ projectId, bugId: link.targetBugId }}
                      className="block text-sm font-medium text-primary hover:underline"
                    >
                      {link.targetBugKey ?? link.targetBugId}
                    </Link>
                  ) : (
                    <span className="block text-sm font-medium text-primary">
                      {link.targetBugKey ?? '—'}
                    </span>
                  )}
                  <p className="truncate text-sm text-foreground">
                    {link.targetBugTitle ?? 'Без названия'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {link.linkType && (
                    <Badge
                      variant="outline"
                      className={BUG_LINK_TYPE_BADGE_CLASS[link.linkType]}
                    >
                      {BUG_LINK_TYPE_LABELS_RU[link.linkType]}
                    </Badge>
                  )}
                  {canManageLinks && link.id && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={unlinkMutation.isPending}
                      onClick={() => handleUnlink(link.id)}
                      aria-label="Удалить связь"
                    >
                      <Unlink className="size-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="gap-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Добавить связь с багом</DialogTitle>
            <DialogDescription>
              Найдите баг этого проекта и выберите тип связи.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleLinkSubmit} className="space-y-4">
            {serverError && (
              <Alert variant="destructive">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label>Тип связи</Label>
              <Select
                value={linkType}
                onValueChange={(value) =>
                  setLinkType(value as BugLinkDtoLinkType)
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RELATES_TO">Связано</SelectItem>
                  <SelectItem value="BLOCKS">Блокирует</SelectItem>
                  <SelectItem value="DUPLICATES">Дубликат</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="link-bug-search">Поиск бага</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="link-bug-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Ключ или заголовок бага"
                  className="pl-9"
                />
              </div>

              <div className="max-h-52 divide-y overflow-y-auto rounded-md border">
                {searchBugsQuery.isPending ? (
                  <p className="p-3 text-center text-sm text-muted-foreground">
                    Поиск…
                  </p>
                ) : candidates.length === 0 ? (
                  <p className="p-3 text-center text-sm text-muted-foreground">
                    Подходящих багов не найдено
                  </p>
                ) : (
                  candidates.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedBugId(item.id ?? null)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-muted',
                        selectedBugId === item.id && 'bg-blue-50',
                      )}
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-medium text-primary">
                          {item.key}
                        </span>{' '}
                        <span className="text-foreground">{item.title}</span>
                      </span>
                    </button>
                  ))
                )}
              </div>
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
                {linkMutation.isPending ? 'Сохранение…' : 'Связать'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
