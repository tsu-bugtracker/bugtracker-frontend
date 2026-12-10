import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  getListLabelsQueryKey,
  useCreateLabel,
  useDeleteLabel,
  useListLabels,
  useMergeLabels,
  useUpdateLabel,
} from '@/api/generated/projects/projects';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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

interface ProjectLabelsTabProps {
  projectId: string;
  readOnly: boolean;
}

export function ProjectLabelsTab({
  projectId,
  readOnly,
}: ProjectLabelsTabProps) {
  const queryClient = useQueryClient();
  const labelsQuery = useListLabels(projectId);
  const createLabel = useCreateLabel();
  const updateLabel = useUpdateLabel();
  const deleteLabel = useDeleteLabel();
  const mergeLabels = useMergeLabels();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#3b82f6');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#3b82f6');
  const [sourceIds, setSourceIds] = useState<Set<string>>(new Set());
  const [targetId, setTargetId] = useState('');

  const labels = labelsQuery.data ?? [];

  const invalidateLabels = () =>
    queryClient.invalidateQueries({
      queryKey: getListLabelsQueryKey(projectId),
    });

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      toast.error('Укажите название метки');
      return;
    }
    try {
      await createLabel.mutateAsync({
        projectId,
        data: { name: trimmed, color: newColor },
      });
      await invalidateLabels();
      setNewName('');
      toast.success('Метка создана');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleSaveEdit = async (labelId: string) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      toast.error('Укажите название метки');
      return;
    }
    try {
      await updateLabel.mutateAsync({
        projectId,
        labelId,
        data: { name: trimmed, color: editColor },
      });
      await invalidateLabels();
      setEditingId(null);
      toast.success('Метка обновлена');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleDelete = async (labelId: string) => {
    try {
      await deleteLabel.mutateAsync({ projectId, labelId });
      await invalidateLabels();
      setSourceIds((prev) => {
        const next = new Set(prev);
        next.delete(labelId);
        return next;
      });
      if (targetId === labelId) {
        setTargetId('');
      }
      toast.success('Метка удалена');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleMerge = async () => {
    if (sourceIds.size === 0 || !targetId) {
      toast.error('Выберите исходные метки и целевую метку');
      return;
    }
    try {
      await mergeLabels.mutateAsync({
        projectId,
        data: {
          sourceLabelIds: Array.from(sourceIds),
          targetLabelId: targetId,
        },
      });
      await invalidateLabels();
      setSourceIds(new Set());
      setTargetId('');
      toast.success('Метки объединены');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  if (labelsQuery.isLoading) {
    return <Skeleton className="h-48 w-full rounded-xl" />;
  }

  return (
    <div className="space-y-6">
      {!readOnly ? (
        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">Новая метка</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreate}
              className="flex flex-wrap items-end gap-4"
            >
              <div className="min-w-48 flex-1 space-y-2">
                <Label htmlFor="new-label-name">Название</Label>
                <Input
                  id="new-label-name"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="Например: backend"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-label-color">Цвет</Label>
                <Input
                  id="new-label-color"
                  type="color"
                  value={newColor}
                  onChange={(event) => setNewColor(event.target.value)}
                  className="h-9 w-16 p-1"
                />
              </div>
              <Button type="submit" disabled={createLabel.isPending}>
                {createLabel.isPending ? 'Добавление...' : 'Добавить'}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle className="text-base">
            Список меток ({labels.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {labels.length === 0 ? (
            <p className="text-sm text-muted-foreground">Меток пока нет.</p>
          ) : (
            <div className="divide-y">
              {labels.map((label) => {
                const isEditing = editingId === label.id;
                return (
                  <div
                    key={label.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    {isEditing && label.id ? (
                      <div className="flex flex-1 flex-wrap items-center gap-3">
                        <Input
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          className="max-w-xs"
                        />
                        <Input
                          type="color"
                          value={editColor}
                          onChange={(event) => setEditColor(event.target.value)}
                          className="h-9 w-14 p-1"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            label.id && void handleSaveEdit(label.id)
                          }
                          disabled={updateLabel.isPending}
                        >
                          Сохранить
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingId(null)}
                        >
                          Отмена
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-3">
                          <span
                            className="h-3.5 w-3.5 rounded-full border"
                            style={{
                              backgroundColor: label.color ?? '#94a3b8',
                            }}
                          />
                          <span className="text-sm font-medium">
                            {label.name}
                          </span>
                        </div>
                        {!readOnly && label.id ? (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Редактировать метку"
                              onClick={() => {
                                setEditingId(label.id ?? null);
                                setEditName(label.name ?? '');
                                setEditColor(label.color ?? '#3b82f6');
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Удалить метку"
                              className="text-destructive hover:text-destructive"
                              onClick={() =>
                                label.id && void handleDelete(label.id)
                              }
                              disabled={deleteLabel.isPending}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {!readOnly && labels.length >= 2 ? (
        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">Слияние меток</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Исходные метки (будут объединены и удалены)</Label>
              <div className="flex flex-wrap gap-3">
                {labels.map((label) => {
                  if (!label.id || label.id === targetId) {
                    return null;
                  }
                  const checked = sourceIds.has(label.id);
                  return (
                    <label
                      key={label.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(state) => {
                          setSourceIds((prev) => {
                            const next = new Set(prev);
                            if (state === true && label.id) {
                              next.add(label.id);
                            } else if (label.id) {
                              next.delete(label.id);
                            }
                            return next;
                          });
                        }}
                      />
                      <span>{label.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-4">
              <div className="min-w-56 space-y-2">
                <Label>Целевая метка</Label>
                <Select
                  value={targetId}
                  onValueChange={(value) => {
                    setTargetId(value);
                    setSourceIds((prev) => {
                      const next = new Set(prev);
                      next.delete(value);
                      return next;
                    });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Выберите целевую метку" />
                  </SelectTrigger>
                  <SelectContent>
                    {labels.map((label) =>
                      label.id && !sourceIds.has(label.id) ? (
                        <SelectItem key={label.id} value={label.id}>
                          {label.name}
                        </SelectItem>
                      ) : null,
                    )}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={
                  sourceIds.size === 0 || !targetId || mergeLabels.isPending
                }
                onClick={() => void handleMerge()}
              >
                {mergeLabels.isPending ? 'Объединение...' : 'Объединить'}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
