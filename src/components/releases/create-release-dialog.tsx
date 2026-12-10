import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getListProjectReleasesQueryKey,
  useCreateRelease,
} from '@/api/generated/releases/releases';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { parseApiError } from '@/lib/api-error';
import { suggestNextVersion } from '@/lib/release-ui';

const createReleaseSchema = z.object({
  version: z
    .string()
    .trim()
    .min(1, 'Укажите версию релиза')
    .max(64, 'Максимум 64 символа'),
  plannedDate: z.string().min(1, 'Укажите дату выпуска'),
  description: z.string().optional(),
});

type CreateReleaseFormValues = z.infer<typeof createReleaseSchema>;

interface CreateReleaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  existingVersions: string[];
  defaultVersion?: string;
  onCreated?: (releaseId: string) => void;
}

export function CreateReleaseDialog({
  open,
  onOpenChange,
  projectId,
  existingVersions,
  defaultVersion,
  onCreated,
}: CreateReleaseDialogProps) {
  const queryClient = useQueryClient();
  const createRelease = useCreateRelease();
  const [duplicateSuggestion, setDuplicateSuggestion] = useState<string | null>(
    null,
  );
  const [serverError, setServerError] = useState<string | null>(null);

  const normalizedExisting = useMemo(
    () => new Set(existingVersions.map((item) => item.trim().toLowerCase())),
    [existingVersions],
  );

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    formState: { errors, submitCount },
  } = useForm<CreateReleaseFormValues>({
    resolver: zodResolver(createReleaseSchema),
    defaultValues: {
      version: defaultVersion ?? '',
      plannedDate: '',
      description: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        version: defaultVersion ?? '',
        plannedDate: '',
        description: '',
      });
      setDuplicateSuggestion(null);
      setServerError(null);
    }
  }, [open, defaultVersion, reset]);

  const requiredErrorCount =
    (errors.version ? 1 : 0) + (errors.plannedDate ? 1 : 0);

  const onSubmit = async (values: CreateReleaseFormValues) => {
    setServerError(null);
    const trimmedVersion = values.version.trim();

    if (normalizedExisting.has(trimmedVersion.toLowerCase())) {
      const next = suggestNextVersion(trimmedVersion, existingVersions);
      setDuplicateSuggestion(next);
      setError('version', {
        type: 'manual',
        message: `Версия ${trimmedVersion} уже существует; предложена ${next}`,
      });
      return;
    }

    try {
      const created = await createRelease.mutateAsync({
        projectId,
        data: {
          version: trimmedVersion,
          plannedDate: values.plannedDate,
          description: values.description?.trim() || undefined,
        },
      });
      await queryClient.invalidateQueries({
        queryKey: getListProjectReleasesQueryKey(projectId),
      });
      toast.success(`Черновик ${trimmedVersion} создан`);
      onOpenChange(false);
      if (created.id && onCreated) {
        onCreated(created.id);
      }
    } catch (error) {
      const parsedError = parseApiError(error);
      if (parsedError.status === 409) {
        const next = suggestNextVersion(trimmedVersion, existingVersions);
        setDuplicateSuggestion(next);
        setError('version', {
          type: 'manual',
          message: `Версия ${trimmedVersion} уже существует; предложена ${next}`,
        });
        return;
      }
      setServerError(parsedError.message);
    }
  };

  const handleUseSuggestedVersion = (
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    if (!duplicateSuggestion) {
      return;
    }
    setValue('version', duplicateSuggestion, { shouldValidate: true });
    setDuplicateSuggestion(null);
    clearErrors('version');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Новый релиз</DialogTitle>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4"
        >
          {submitCount > 0 && requiredErrorCount > 0 && !duplicateSuggestion ? (
            <Alert
              variant="destructive"
              className="border-destructive/30 bg-destructive/5"
            >
              <AlertTitle>
                Заполните обязательные поля · {requiredErrorCount}
              </AlertTitle>
              <AlertDescription>
                Проверьте выделенные поля и создайте черновик снова.
              </AlertDescription>
            </Alert>
          ) : null}

          {serverError ? (
            <Alert
              variant="destructive"
              className="border-destructive/30 bg-destructive/5"
            >
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="create-release-version">
                Версия <span className="text-destructive">*</span>
              </Label>
              <Input
                id="create-release-version"
                placeholder="Например: 1.2.1"
                aria-invalid={Boolean(errors.version)}
                {...register('version', {
                  onChange: () => {
                    if (duplicateSuggestion) {
                      setDuplicateSuggestion(null);
                    }
                  },
                })}
              />
              {errors.version ? (
                <p className="text-xs text-destructive">
                  {errors.version.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-release-date">
                Дата выпуска <span className="text-destructive">*</span>
              </Label>
              <Input
                id="create-release-date"
                type="date"
                aria-invalid={Boolean(errors.plannedDate)}
                {...register('plannedDate')}
              />
              {errors.plannedDate ? (
                <p className="text-xs text-destructive">
                  {errors.plannedDate.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="create-release-description">Примечания</Label>
            <Textarea
              id="create-release-description"
              rows={4}
              placeholder="Следующий цикл исправлений."
              {...register('description')}
            />
          </div>

          <p className="text-xs text-muted-foreground">
            Состав релиза добавите после создания — в черновике.
          </p>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createRelease.isPending}
            >
              Отмена
            </Button>
            {duplicateSuggestion ? (
              <Button
                key="use-suggested-version"
                type="button"
                onClick={handleUseSuggestedVersion}
              >
                Использовать {duplicateSuggestion}
              </Button>
            ) : (
              <Button
                key="submit-create-release"
                type="submit"
                disabled={createRelease.isPending}
              >
                {createRelease.isPending ? 'Создание...' : 'Создать черновик'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
