import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import type { AddProjectMemberRequestRole } from '@/api/generated/model';
import {
  getGetProjectQueryKey,
  getListInvitationsQueryKey,
  getListTeamQueryKey,
  useAddMember,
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
import { ROLE_LABELS_RU } from '@/lib/permissions';

const ROLE_OPTIONS: ReadonlyArray<{
  value: AddProjectMemberRequestRole;
  label: string;
}> = [
  { value: 'TEAM_LEAD', label: ROLE_LABELS_RU.TEAM_LEAD },
  { value: 'DEVELOPER', label: ROLE_LABELS_RU.DEVELOPER },
  { value: 'TESTER', label: ROLE_LABELS_RU.TESTER },
  { value: 'OBSERVER', label: ROLE_LABELS_RU.OBSERVER },
];

const inviteMemberSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Введите e-mail')
    .email('Введите корректный e-mail'),
  role: z.enum(['TEAM_LEAD', 'DEVELOPER', 'TESTER', 'OBSERVER'], {
    message: 'Выберите роль для участника',
  }),
});

type InviteMemberFormValues = z.infer<typeof inviteMemberSchema>;

interface InviteMemberDialogProps {
  projectId: string;
  open: boolean;
  defaultRole?: AddProjectMemberRequestRole;
  onOpenChange: (open: boolean) => void;
}

export function InviteMemberDialog({
  projectId,
  open,
  defaultRole = 'DEVELOPER',
  onOpenChange,
}: InviteMemberDialogProps) {
  const queryClient = useQueryClient();
  const addMember = useAddMember();

  const form = useForm<InviteMemberFormValues>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: {
      email: '',
      role: defaultRole,
    },
  });

  const { reset: resetAddMember } = addMember;

  useEffect(() => {
    if (open) {
      form.reset({ email: '', role: defaultRole });
      resetAddMember();
    }
  }, [open, defaultRole, form, resetAddMember]);

  const apiError = addMember.error ? parseApiError(addMember.error) : null;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const result = await addMember.mutateAsync({
        projectId,
        data: {
          email: values.email,
          role: values.role,
        },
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

      toast.success(
        result.invitation
          ? 'Приглашение отправлено на указанный e-mail'
          : 'Участник добавлен в проект',
      );
      onOpenChange(false);
    } catch {
      // Error is rendered inside the dialog via apiError.
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Пригласить участника</DialogTitle>
          <DialogDescription>
            Отправим приглашение на почту. Если адрес не зарегистрирован,
            человек сможет создать аккаунт по ссылке из письма.
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={onSubmit} className="space-y-4">
          {apiError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {apiError.message}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="invite-email">E-mail *</Label>
            <Input
              id="invite-email"
              type="email"
              placeholder="new.student@example.com"
              autoComplete="email"
              aria-invalid={Boolean(form.formState.errors.email)}
              {...form.register('email')}
            />
            {form.formState.errors.email && (
              <p className="text-xs text-destructive">
                {form.formState.errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="invite-role">Роль в проекте *</Label>
            <Controller
              control={form.control}
              name="role"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="invite-role"
                    className="w-full"
                    aria-invalid={Boolean(form.formState.errors.role)}
                  >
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
              )}
            />
            {form.formState.errors.role && (
              <p className="text-xs text-destructive">
                {form.formState.errors.role.message}
              </p>
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={addMember.isPending}
            >
              Отмена
            </Button>
            <Button type="submit" disabled={addMember.isPending}>
              {addMember.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Отправить приглашение
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
