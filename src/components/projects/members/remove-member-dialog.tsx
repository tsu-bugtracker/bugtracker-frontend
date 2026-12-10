import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ProjectMemberDto } from '@/api/generated/model';
import {
  getGetProjectQueryKey,
  getListTeamQueryKey,
  useRemoveMember,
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

interface RemoveMemberDialogProps {
  projectId: string;
  member: ProjectMemberDto | null;
  testersCount: number;
  teamLeadsCount: number;
  onOpenChange: (open: boolean) => void;
}

export function RemoveMemberDialog({
  projectId,
  member,
  testersCount,
  teamLeadsCount,
  onOpenChange,
}: RemoveMemberDialogProps) {
  const queryClient = useQueryClient();
  const removeMember = useRemoveMember();

  const [activeMember, setActiveMember] = useState<ProjectMemberDto | null>(
    member,
  );
  const { reset: resetRemoveMember } = removeMember;

  useEffect(() => {
    if (member) {
      setActiveMember(member);
      resetRemoveMember();
    }
  }, [member, resetRemoveMember]);

  const targetMember = member ?? activeMember;
  const displayName =
    targetMember?.user?.fullName ?? targetMember?.user?.email ?? 'участника';
  const isLastTester = targetMember?.role === 'TESTER' && testersCount <= 1;
  const isLastTeamLead =
    targetMember?.role === 'TEAM_LEAD' && teamLeadsCount <= 1;
  const isBlocked = isLastTester || isLastTeamLead;
  const apiError = removeMember.error
    ? parseApiError(removeMember.error)
    : null;

  const handleConfirm = async () => {
    if (!targetMember?.id || isBlocked) {
      return;
    }

    try {
      await removeMember.mutateAsync({
        projectId,
        memberId: targetMember.id,
      });

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListTeamQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetProjectQueryKey(projectId),
        }),
      ]);

      toast.success(`Участник ${displayName} исключён из проекта`);
      onOpenChange(false);
    } catch {
      // Error is rendered inside the dialog via apiError.
    }
  };

  return (
    <Dialog open={Boolean(member)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Исключить {displayName}?</DialogTitle>
          <DialogDescription>
            Он потеряет доступ к проекту. Созданные им баги и комментарии
            останутся, авторство сохранится.
          </DialogDescription>
        </DialogHeader>

        {isLastTester && (
          <div
            role="alert"
            className="flex gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <p>
              Нельзя исключить последнего тестировщика — сначала назначьте
              тестировщиком другого участника.
            </p>
          </div>
        )}

        {isLastTeamLead && (
          <div
            role="alert"
            className="flex gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <p>
              Нельзя исключить последнего тимлида — сначала назначьте тимлидом
              другого участника.
            </p>
          </div>
        )}

        {apiError && !isBlocked && (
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
            disabled={removeMember.isPending}
          >
            Отмена
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={isBlocked || removeMember.isPending}
          >
            {removeMember.isPending && (
              <Loader2 className="size-4 animate-spin" />
            )}
            Исключить участника
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
