import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  getListComponentsQueryKey,
  useCreateComponent,
  useDeleteComponent,
  useListComponents,
  useListTeam,
  useUpdateComponent,
} from '@/api/generated/projects/projects';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

interface ProjectComponentsTabProps {
  projectId: string;
  readOnly: boolean;
}

const NO_OWNER = '__NONE__';

export function ProjectComponentsTab({
  projectId,
  readOnly,
}: ProjectComponentsTabProps) {
  const queryClient = useQueryClient();
  const componentsQuery = useListComponents(projectId);
  const teamQuery = useListTeam(projectId);
  const createComponent = useCreateComponent();
  const updateComponent = useUpdateComponent();
  const deleteComponent = useDeleteComponent();

  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newOwnerId, setNewOwnerId] = useState(NO_OWNER);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editOwnerId, setEditOwnerId] = useState(NO_OWNER);

  const components = componentsQuery.data ?? [];
  const developers = (teamQuery.data?.members ?? []).filter(
    (member) => member.role === 'DEVELOPER' || member.role === 'TEAM_LEAD',
  );

  const invalidateComponents = () =>
    queryClient.invalidateQueries({
      queryKey: getListComponentsQueryKey(projectId),
    });

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      toast.error('Укажите название компонента');
      return;
    }
    try {
      await createComponent.mutateAsync({
        projectId,
        data: {
          name: trimmed,
          description: newDescription.trim() || undefined,
          ownerDeveloperId: newOwnerId === NO_OWNER ? undefined : newOwnerId,
        },
      });
      await invalidateComponents();
      setNewName('');
      setNewDescription('');
      setNewOwnerId(NO_OWNER);
      toast.success('Компонент создан');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleSaveEdit = async (componentId: string) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      toast.error('Укажите название компонента');
      return;
    }
    try {
      await updateComponent.mutateAsync({
        projectId,
        componentId,
        data: {
          name: trimmed,
          description: editDescription.trim() || undefined,
          ownerDeveloperId: editOwnerId === NO_OWNER ? undefined : editOwnerId,
        },
      });
      await invalidateComponents();
      setEditingId(null);
      toast.success('Компонент обновлён');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleDelete = async (componentId: string) => {
    try {
      await deleteComponent.mutateAsync({ projectId, componentId });
      await invalidateComponents();
      toast.success('Компонент удалён');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  if (componentsQuery.isLoading) {
    return <Skeleton className="h-48 w-full rounded-xl" />;
  }

  return (
    <div className="space-y-6">
      {!readOnly ? (
        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">Новый компонент</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="new-component-name">Название</Label>
                  <Input
                    id="new-component-name"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    placeholder="Например: Авторизация"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Ответственный</Label>
                  <Select value={newOwnerId} onValueChange={setNewOwnerId}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Не выбран" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_OWNER}>Не выбран</SelectItem>
                      {developers.map((member) =>
                        member.user?.id ? (
                          <SelectItem
                            key={member.user.id}
                            value={member.user.id}
                          >
                            {member.user.fullName ?? member.user.email}
                          </SelectItem>
                        ) : null,
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-component-desc">Описание</Label>
                <Input
                  id="new-component-desc"
                  value={newDescription}
                  onChange={(event) => setNewDescription(event.target.value)}
                  placeholder="Краткое описание зоны ответственности..."
                />
              </div>
              <Button type="submit" disabled={createComponent.isPending}>
                {createComponent.isPending ? 'Добавление...' : 'Добавить'}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle className="text-base">
            Компоненты ({components.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {components.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Компонентов пока нет.
            </p>
          ) : (
            <div className="divide-y">
              {components.map((component) => {
                const isEditing = editingId === component.id;
                return (
                  <div key={component.id} className="py-3">
                    {isEditing && component.id ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <Input
                            value={editName}
                            onChange={(event) =>
                              setEditName(event.target.value)
                            }
                          />
                          <Select
                            value={editOwnerId}
                            onValueChange={setEditOwnerId}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Не выбран" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NO_OWNER}>
                                Не выбран
                              </SelectItem>
                              {developers.map((member) =>
                                member.user?.id ? (
                                  <SelectItem
                                    key={member.user.id}
                                    value={member.user.id}
                                  >
                                    {member.user.fullName ?? member.user.email}
                                  </SelectItem>
                                ) : null,
                              )}
                            </SelectContent>
                          </Select>
                        </div>
                        <Input
                          value={editDescription}
                          onChange={(event) =>
                            setEditDescription(event.target.value)
                          }
                          placeholder="Описание"
                        />
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              component.id && void handleSaveEdit(component.id)
                            }
                            disabled={updateComponent.isPending}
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
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-0.5">
                          <p className="text-sm font-medium">
                            {component.name}
                          </p>
                          {component.description ? (
                            <p className="text-xs text-muted-foreground">
                              {component.description}
                            </p>
                          ) : null}
                          <p className="text-xs text-muted-foreground">
                            Ответственный:{' '}
                            {component.ownerDeveloper?.fullName ??
                              component.ownerDeveloper?.email ??
                              'Не назначен'}
                          </p>
                        </div>
                        {!readOnly && component.id ? (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Редактировать компонент"
                              onClick={() => {
                                setEditingId(component.id ?? null);
                                setEditName(component.name ?? '');
                                setEditDescription(component.description ?? '');
                                setEditOwnerId(
                                  component.ownerDeveloper?.id ?? NO_OWNER,
                                );
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Удалить компонент"
                              className="text-destructive hover:text-destructive"
                              onClick={() =>
                                component.id && void handleDelete(component.id)
                              }
                              disabled={deleteComponent.isPending}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
