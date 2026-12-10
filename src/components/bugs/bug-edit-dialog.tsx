import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getGetBugHistoryQueryKey,
  getGetBugQueryKey,
  getListProjectBugsQueryKey,
  useUpdateBug,
} from '@/api/generated/bugs/bugs';
import type { BugDetailsDto } from '@/api/generated/model';
import {
  getListLabelsQueryKey,
  useListComponents,
  useListLabels,
} from '@/api/generated/projects/projects';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
import { Textarea } from '@/components/ui/textarea';
import { parseApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

const NONE_COMPONENT_VALUE = '__none__';

const editBugSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Укажите заголовок бага')
    .max(255, 'Максимум 255 символов'),
  description: z.string().optional(),
  expectedResult: z.string().optional(),
  actualResult: z.string().optional(),
  environment: z.string().optional(),
  componentId: z.string().optional(),
});

type EditBugFormValues = z.infer<typeof editBugSchema>;

interface BugEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  bug: BugDetailsDto;
}

function parseSteps(raw?: string | null): string[] {
  if (!raw?.trim()) {
    return [''];
  }
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : [''];
}

export function BugEditDialog({
  open,
  onOpenChange,
  projectId,
  bug,
}: BugEditDialogProps) {
  const queryClient = useQueryClient();
  const componentsQuery = useListComponents(projectId, {
    query: { enabled: open },
  });
  const labelsQuery = useListLabels(projectId, {
    query: { enabled: open },
  });
  const updateBugMutation = useUpdateBug();

  const [steps, setSteps] = useState<string[]>(() =>
    parseSteps(bug.stepsToReproduce),
  );
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>(() =>
    (bug.labels ?? [])
      .map((label) => label.id)
      .filter((id): id is string => Boolean(id)),
  );
  const [newLabelInput, setNewLabelInput] = useState('');
  const [newLabels, setNewLabels] = useState<string[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<EditBugFormValues>({
    resolver: zodResolver(editBugSchema),
    defaultValues: {
      title: bug.title ?? '',
      description: bug.description ?? '',
      expectedResult: bug.expectedResult ?? '',
      actualResult: bug.actualResult ?? '',
      environment: bug.environment ?? '',
      componentId: bug.component?.id ?? NONE_COMPONENT_VALUE,
    },
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    reset({
      title: bug.title ?? '',
      description: bug.description ?? '',
      expectedResult: bug.expectedResult ?? '',
      actualResult: bug.actualResult ?? '',
      environment: bug.environment ?? '',
      componentId: bug.component?.id ?? NONE_COMPONENT_VALUE,
    });
    setSteps(parseSteps(bug.stepsToReproduce));
    setSelectedLabelIds(
      (bug.labels ?? [])
        .map((label) => label.id)
        .filter((id): id is string => Boolean(id)),
    );
    setNewLabelInput('');
    setNewLabels([]);
    setServerError(null);
  }, [open, bug, reset]);

  const componentValue = watch('componentId') ?? NONE_COMPONENT_VALUE;

  const toggleLabel = (labelId: string) => {
    setSelectedLabelIds((prev) =>
      prev.includes(labelId)
        ? prev.filter((id) => id !== labelId)
        : [...prev, labelId],
    );
  };

  const handleAddNewLabel = () => {
    const trimmed = newLabelInput.trim();
    if (!trimmed) {
      return;
    }
    const existing = (labelsQuery.data ?? []).find(
      (label) => label.name?.toLowerCase() === trimmed.toLowerCase(),
    );
    if (existing?.id) {
      if (!selectedLabelIds.includes(existing.id)) {
        setSelectedLabelIds((prev) => [...prev, existing.id as string]);
      }
      setNewLabelInput('');
      return;
    }
    if (
      !newLabels.some((item) => item.toLowerCase() === trimmed.toLowerCase())
    ) {
      setNewLabels((prev) => [...prev, trimmed]);
    }
    setNewLabelInput('');
  };

  const onSubmit = async (values: EditBugFormValues) => {
    if (!bug.id) {
      return;
    }
    setServerError(null);

    const formattedSteps = steps
      .map((step) => step.trim())
      .filter(Boolean)
      .map((step, index) => `${index + 1}. ${step}`)
      .join('\n');

    try {
      await updateBugMutation.mutateAsync({
        bugId: bug.id,
        data: {
          title: values.title.trim(),
          description: values.description?.trim() ?? '',
          stepsToReproduce: formattedSteps,
          expectedResult: values.expectedResult?.trim() ?? '',
          actualResult: values.actualResult?.trim() ?? '',
          environment: values.environment?.trim() ?? '',
          componentId:
            values.componentId && values.componentId !== NONE_COMPONENT_VALUE
              ? values.componentId
              : undefined,
          labelIds: selectedLabelIds,
          newLabels,
        },
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bug.id) }),
        queryClient.invalidateQueries({
          queryKey: getGetBugHistoryQueryKey(bug.id),
        }),
        queryClient.invalidateQueries({
          queryKey: getListProjectBugsQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListLabelsQueryKey(projectId),
        }),
      ]);

      toast.success('Карточка бага обновлена');
      onOpenChange(false);
    } catch (error) {
      setServerError(
        parseApiError(error).message || 'Не удалось обновить карточку бага',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Редактировать баг {bug.key ?? ''}</DialogTitle>
          <DialogDescription>
            Все изменения фиксируются в истории карточки бага.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError && (
            <Alert variant="destructive">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="edit-bug-title">Заголовок</Label>
            <Input
              id="edit-bug-title"
              {...register('title')}
              aria-invalid={Boolean(errors.title)}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-bug-description">Описание</Label>
            <Textarea
              id="edit-bug-description"
              rows={3}
              {...register('description')}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Шаги воспроизведения</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSteps((prev) => [...prev, ''])}
              >
                <Plus className="size-3.5" />
                Добавить шаг
              </Button>
            </div>
            <div className="space-y-2">
              {steps.map((step, index) => (
                <div key={index} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-left text-xs font-medium text-muted-foreground">
                    {index + 1}.
                  </span>
                  <Input
                    value={step}
                    onChange={(event) => {
                      const next = [...steps];
                      next[index] = event.target.value;
                      setSteps(next);
                    }}
                    placeholder={`Шаг ${index + 1}`}
                  />
                  {steps.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() =>
                        setSteps((prev) => prev.filter((_, i) => i !== index))
                      }
                      aria-label={`Удалить шаг ${index + 1}`}
                    >
                      <Trash2 className="size-4 text-muted-foreground" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
            <div className="space-y-2">
              <Label htmlFor="edit-bug-expected">Ожидаемый результат</Label>
              <Textarea
                id="edit-bug-expected"
                rows={2}
                {...register('expectedResult')}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-bug-actual">Фактический результат</Label>
              <Textarea
                id="edit-bug-actual"
                rows={2}
                {...register('actualResult')}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
            <div className="space-y-2">
              <Label htmlFor="edit-bug-env">Окружение</Label>
              <Input
                id="edit-bug-env"
                placeholder="build-47, Windows 11, Chrome 121"
                {...register('environment')}
              />
            </div>
            <div className="space-y-2">
              <Label>Компонент</Label>
              <Select
                value={componentValue}
                onValueChange={(value) => setValue('componentId', value)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Не выбран" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_COMPONENT_VALUE}>
                    Не выбран
                  </SelectItem>
                  {(componentsQuery.data ?? []).map((component) =>
                    component.id ? (
                      <SelectItem key={component.id} value={component.id}>
                        {component.name}
                      </SelectItem>
                    ) : null,
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Метки</Label>
            <div className="flex flex-wrap gap-1.5">
              {[...(labelsQuery.data ?? [])]
                .sort((a, b) =>
                  (a.name ?? '').localeCompare(b.name ?? '', 'ru', {
                    sensitivity: 'base',
                  }),
                )
                .map((label) => {
                  if (!label.id) {
                    return null;
                  }
                  const selected = selectedLabelIds.includes(label.id);
                  return (
                    <button
                      key={label.id}
                      type="button"
                      onClick={() => toggleLabel(label.id as string)}
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
                        selected
                          ? 'border-blue-300 bg-blue-50 text-blue-700'
                          : 'border-border bg-card text-muted-foreground hover:bg-muted',
                      )}
                    >
                      #{label.name}
                    </button>
                  );
                })}
              {newLabels.map((name) => (
                <Badge key={name} variant="secondary" className="gap-1">
                  #{name}
                  <button
                    type="button"
                    onClick={() =>
                      setNewLabels((prev) =>
                        prev.filter((item) => item !== name),
                      )
                    }
                    aria-label={`Убрать метку ${name}`}
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newLabelInput}
                onChange={(event) => setNewLabelInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleAddNewLabel();
                  }
                }}
                placeholder="Новая метка"
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleAddNewLabel}
              >
                Добавить
              </Button>
            </div>
          </div>

          <DialogFooter className="border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Отмена
            </Button>
            <Button type="submit" disabled={updateBugMutation.isPending}>
              {updateBugMutation.isPending ? 'Сохранение…' : 'Сохранить'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
