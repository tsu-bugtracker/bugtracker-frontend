import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ProjectInvitationDto } from '@/api/generated/model';
import {
  getGetProjectQueryKey,
  getListInvitationsQueryKey,
  getListTeamQueryKey,
  useCancelInvitation,
} from '@/api/generated/projects/projects';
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

interface CancelInvitationDialogProps {
  projectId: string;
  invitation: ProjectInvitationDto | null;
  onOpenChange: (open: boolean) => void;
}

export function CancelInvitationDialog({
  projectId,
  invitation,
  onOpenChange,
}: CancelInvitationDialogProps) {
  const queryClient = useQueryClient();
  const cancelInvitation = useCancelInvitation();

  // Keep the last non-null invitation so the dialog text does not flicker while closing.
  const [activeInvitation, setActiveInvitation] =
    useState<ProjectInvitationDto | null>(invitation);
  const { reset: resetCancel } = cancelInvitation;

  useEffect(() => {
    if (invitation) {
      setActiveInvitation(invitation);
      resetCancel();
    }
  }, [invitation, resetCancel]);

  const targetInvitation = invitation ?? activeInvitation;
  const email = targetInvitation?.email ?? 'указанного адреса';
  const apiError = cancelInvitation.error
    ? parseApiError(cancelInvitation.error)
    : null;

  const handleConfirm = async () => {
    if (!targetInvitation?.id) {
      return;
    }

    try {
      await cancelInvitation.mutateAsync({
        projectId,
        invitationId: targetInvitation.id,
      });

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListTeamQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListInvitationsQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetProjectQueryKey(projectId),
        }),
      ]);

      toast.success('Приглашение отозвано');
      onOpenChange(false);
    } catch {
      // Error is rendered inside the dialog via apiError.
    }
  };

  return (
    <Dialog open={Boolean(invitation)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Отозвать приглашение?</DialogTitle>
          <DialogDescription>
            Приглашение для {email} перестанет действовать. Отправить его снова
            можно в любой момент.
          </DialogDescription>
        </DialogHeader>

        {apiError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            {apiError.message}
          </div>
        )}

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={cancelInvitation.isPending}
          >
            Оставить
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={cancelInvitation.isPending}
          >
            {cancelInvitation.isPending && (
              <Loader2 className="size-4 animate-spin" />
            )}
            Отозвать приглашение
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
