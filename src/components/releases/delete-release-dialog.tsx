import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  getListProjectReleasesQueryKey,
  useDeleteRelease,
} from '@/api/generated/releases/releases';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { parseApiError } from '@/lib/api-error';
import { formatReleaseVersion, pluralizeRu } from '@/lib/release-ui';

interface DeleteReleaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  release: {
    id: string;
    version?: string | null;
    bugsCount?: number;
  } | null;
  onDeleted?: () => void;
}

export function DeleteReleaseDialog({
  open,
  onOpenChange,
  projectId,
  release,
  onDeleted,
}: DeleteReleaseDialogProps) {
  const queryClient = useQueryClient();
  const deleteRelease = useDeleteRelease();

  const versionLabel = formatReleaseVersion(release?.version);
  const count = release?.bugsCount ?? 0;
  const bugsWord = pluralizeRu(count, 'баг', 'бага', 'багов');

  const handleDelete = async () => {
    if (!release) {
      return;
    }

    try {
      await deleteRelease.mutateAsync({ releaseId: release.id });
      await queryClient.invalidateQueries({
        queryKey: getListProjectReleasesQueryKey(projectId),
      });
      toast.success(`Черновик ${versionLabel} удалён`);
      onOpenChange(false);
      onDeleted?.();
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Удалить черновик {versionLabel}?</DialogTitle>
          <DialogDescription className="pt-1 text-sm text-muted-foreground">
            Черновик и его состав будут удалены безвозвратно. {count} {bugsWord}{' '}
            останутся в бэклоге — их можно включить в другой релиз.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleteRelease.isPending}
          >
            Отмена
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={deleteRelease.isPending}
          >
            {deleteRelease.isPending ? 'Удаление...' : 'Удалить черновик'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
