import { useEffect, useState } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetProjectQueryKey,
  getListProjectsQueryKey,
  useArchiveProject,
  useGetProject,
  useUpdateProject,
} from '@/api/generated/projects/projects';
import { ProjectComponentsTab } from '@/components/settings/project-components-tab';
import { ProjectGitTab } from '@/components/settings/project-git-tab';
import { ProjectLabelsTab } from '@/components/settings/project-labels-tab';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { parseApiError } from '@/lib/api-error';
import { canManageProjectSettings } from '@/lib/permissions';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/settings/',
)({
  component: ProjectSettingsPage,
});

function ProjectSettingsPage() {
  const { projectId } = Route.useParams();
  const queryClient = useQueryClient();

  const projectQuery = useGetProject(projectId);
  const updateProject = useUpdateProject();
  const archiveProject = useArchiveProject();

  const project = projectQuery.data;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [techStack, setTechStack] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [archiveOpen, setArchiveOpen] = useState(false);

  useEffect(() => {
    if (!project) {
      return;
    }
    setName(project.name ?? '');
    setDescription(project.description ?? '');
    setTechStack(project.techStack ?? '');
    setStartDate(project.startDate ?? '');
    setEndDate(project.endDate ?? '');
  }, [project]);

  if (projectQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (projectQuery.isError || !project) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Alert variant="destructive">
          <AlertDescription>
            {parseApiError(projectQuery.error).message}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const isTeamLead = canManageProjectSettings(project.myRole);
  const isDeveloper = project.myRole === 'DEVELOPER';
  const isArchived = project.status === 'ARCHIVED';
  const projectName = project.name ?? 'Проект';

  if (!isTeamLead && !isDeveloper) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle className="text-base">Только для тимлида</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Изменять параметры проекта, метки, компоненты и Git-интеграцию
              может только тимлид.
            </p>
            <Button asChild variant="outline">
              <Link to="/projects/$projectId/bugs" params={{ projectId }}>
                Вернуться к багам
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isDeveloper) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <nav className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link
            to="/projects/$projectId/bugs"
            params={{ projectId }}
            className="hover:text-foreground"
          >
            {projectName}
          </Link>
          <span>/</span>
          <span className="text-foreground">Настройки · Git-интеграция</span>
        </nav>

        <div>
          <h1 className="text-3xl font-bold tracking-tight">Git-интеграция</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Подключение репозитория и синхронизация коммитов для «{projectName}
            ».
          </p>
        </div>

        <ProjectGitTab
          projectId={projectId}
          readOnly={isArchived}
          canSync={!isArchived}
        />
      </div>
    );
  }

  const handleSaveGeneral = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error('Укажите название проекта');
      return;
    }
    try {
      await updateProject.mutateAsync({
        projectId,
        data: {
          name: trimmedName,
          description: description.trim() || undefined,
          techStack: techStack.trim() || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getGetProjectQueryKey(projectId),
        }),
        queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() }),
      ]);
      toast.success('Настройки проекта сохранены');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleArchive = async () => {
    try {
      await archiveProject.mutateAsync({ projectId });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getGetProjectQueryKey(projectId),
        }),
        queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() }),
      ]);
      setArchiveOpen(false);
      toast.success('Проект переведён в архив');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <nav className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          to="/projects/$projectId/bugs"
          params={{ projectId }}
          className="hover:text-foreground"
        >
          {projectName}
        </Link>
        <span>/</span>
        <span className="text-foreground">Настройки</span>
      </nav>

      <div>
        <h1 className="text-3xl font-bold tracking-tight">Настройки проекта</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Основные параметры, метки, компоненты и подключение Git для «
          {projectName}».
        </p>
      </div>

      {isArchived ? (
        <Alert className="items-center border-amber-200 bg-amber-50/70 text-amber-900 [&>svg]:translate-y-0 [&>svg]:text-amber-600">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-amber-900">
            Проект в архиве — редактирование настроек недоступно.
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="general" className="space-y-6">
        <TabsList>
          <TabsTrigger value="general">Основные</TabsTrigger>
          <TabsTrigger value="labels">Метки</TabsTrigger>
          <TabsTrigger value="components">Компоненты</TabsTrigger>
          <TabsTrigger value="git">Git-интеграция</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-6">
          <Card className="gap-4 py-5">
            <CardHeader>
              <CardTitle className="text-base">Основные сведения</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveGeneral} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="settings-project-name">Название</Label>
                  <Input
                    id="settings-project-name"
                    value={name}
                    disabled={isArchived}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="settings-project-desc">Описание</Label>
                  <Textarea
                    id="settings-project-desc"
                    rows={3}
                    value={description}
                    disabled={isArchived}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="settings-project-stack">
                    Стек технологий
                  </Label>
                  <Input
                    id="settings-project-stack"
                    value={techStack}
                    disabled={isArchived}
                    onChange={(event) => setTechStack(event.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="settings-start-date">Дата начала</Label>
                    <Input
                      id="settings-start-date"
                      type="date"
                      value={startDate}
                      disabled={isArchived}
                      onChange={(event) => setStartDate(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="settings-end-date">Дата окончания</Label>
                    <Input
                      id="settings-end-date"
                      type="date"
                      value={endDate}
                      disabled={isArchived}
                      onChange={(event) => setEndDate(event.target.value)}
                    />
                  </div>
                </div>

                {!isArchived ? (
                  <Button type="submit" disabled={updateProject.isPending}>
                    {updateProject.isPending ? 'Сохранение...' : 'Сохранить'}
                  </Button>
                ) : null}
              </form>
            </CardContent>
          </Card>

          {!isArchived ? (
            <Card className="gap-4 border-destructive/30 py-5">
              <CardHeader>
                <CardTitle className="text-base text-destructive">
                  Архивация проекта
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-muted-foreground">
                  После архивации проект перейдёт в режим только для чтения.
                </p>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setArchiveOpen(true)}
                >
                  Архивировать проект
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="labels">
          <ProjectLabelsTab projectId={projectId} readOnly={isArchived} />
        </TabsContent>

        <TabsContent value="components">
          <ProjectComponentsTab projectId={projectId} readOnly={isArchived} />
        </TabsContent>

        <TabsContent value="git">
          <ProjectGitTab
            projectId={projectId}
            readOnly={isArchived}
            canSync={false}
          />
        </TabsContent>
      </Tabs>

      <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Архивировать проект «{projectName}»?</DialogTitle>
            <DialogDescription>
              Все баги, релизы и участники останутся доступны для просмотра, но
              создавать и изменять данные будет нельзя.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setArchiveOpen(false)}
              disabled={archiveProject.isPending}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleArchive()}
              disabled={archiveProject.isPending}
            >
              {archiveProject.isPending ? 'Архивация...' : 'Архивировать'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
