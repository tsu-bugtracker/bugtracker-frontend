import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type {
  ProjectMemberDto,
  UpdateMemberRoleRequestRole,
} from '@/api/generated/model';
import {
  getGetProjectQueryKey,
  getListTeamQueryKey,
  useUpdateMemberRole,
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { parseApiError } from '@/lib/api-error';
import { ROLE_LABELS_RU } from '@/lib/permissions';

const ROLE_OPTIONS: ReadonlyArray<{
  value: UpdateMemberRoleRequestRole;
  label: string;
}> = [
  { value: 'TEAM_LEAD', label: ROLE_LABELS_RU.TEAM_LEAD },
  { value: 'DEVELOPER', label: ROLE_LABELS_RU.DEVELOPER },
  { value: 'TESTER', label: ROLE_LABELS_RU.TESTER },
  { value: 'OBSERVER', label: ROLE_LABELS_RU.OBSERVER },
];

interface ChangeRoleDialogProps {
  projectId: string;
  member: ProjectMemberDto | null;
  testersCount: number;
  teamLeadsCount: number;
  onOpenChange: (open: boolean) => void;
}

export function ChangeRoleDialog({
  projectId,
  member,
  testersCount,
  teamLeadsCount,
  onOpenChange,
}: ChangeRoleDialogProps) {
  const queryClient = useQueryClient();
  const updateRole = useUpdateMemberRole();
  const [activeMember, setActiveMember] = useState<ProjectMemberDto | null>(
    member,
  );
  const [selectedRole, setSelectedRole] =
    useState<UpdateMemberRoleRequestRole>('DEVELOPER');

  const { reset: resetUpdateRole } = updateRole;

  useEffect(() => {
    if (member) {
      setActiveMember(member);
      if (member.role) {
        setSelectedRole(member.role);
      }
      resetUpdateRole();
    }
  }, [member, resetUpdateRole]);

  const targetMember = member ?? activeMember;
  const displayName =
    targetMember?.user?.fullName ?? targetMember?.user?.email ?? 'Участник';
  const isLastTester = targetMember?.role === 'TESTER' && testersCount <= 1;
  const isLastTeamLead =
    targetMember?.role === 'TEAM_LEAD' && teamLeadsCount <= 1;

  const isDowngradingLastTester = isLastTester && selectedRole !== 'TESTER';
  const isDowngradingLastTeamLead =
    isLastTeamLead && selectedRole !== 'TEAM_LEAD';
  const isUnchanged = selectedRole === targetMember?.role;
  const isBlocked = isDowngradingLastTester || isDowngradingLastTeamLead;

  const apiError = updateRole.error ? parseApiError(updateRole.error) : null;

  const handleSave = async () => {
    if (!targetMember?.id || isBlocked || isUnchanged) {
      return;
    }

    try {
      await updateRole.mutateAsync({
        projectId,
        memberId: targetMember.id,
        data: { role: selectedRole },
      });

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListTeamQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetProjectQueryKey(projectId),
        }),
      ]);

      toast.success(
        `Роль участника ${displayName} изменена на «${ROLE_LABELS_RU[selectedRole]}»`,
      );
      onOpenChange(false);
    } catch {
      // Error is rendered inside the dialog via apiError.
    }
  };

  return (
    <Dialog open={Boolean(member)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Изменить роль · {displayName}</DialogTitle>
          {isLastTester ? (
            <DialogDescription>
              {displayName} — единственный тестировщик в проекте.
            </DialogDescription>
          ) : isLastTeamLead ? (
            <DialogDescription>
              {displayName} — единственный тимлид в проекте.
            </DialogDescription>
          ) : (
            <DialogDescription>
              Новая роль вступит в силу сразу после сохранения.
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="change-member-role">Новая роль</Label>
            <Select
              value={selectedRole}
              onValueChange={(value) =>
                setSelectedRole(value as UpdateMemberRoleRequestRole)
              }
            >
              <SelectTrigger id="change-member-role" className="w-full">
                <SelectValue placeholder="Выберите роль" />
              </SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isDowngradingLastTester && (
            <div
              role="alert"
              className="flex gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p>
                Сначала назначьте тестировщиком другого участника — без
                тестировщика проект останется без проверки багов.
              </p>
            </div>
          )}

          {isDowngradingLastTeamLead && (
            <div
              role="alert"
              className="flex gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p>
                Сначала назначьте тимлидом другого участника — в проекте должен
                остаться минимум один тимлид.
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
        </div>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={updateRole.isPending}
          >
            Отмена
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isBlocked || isUnchanged || updateRole.isPending}
          >
            {updateRole.isPending && (
              <Loader2 className="size-4 animate-spin" />
            )}
            Сохранить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
