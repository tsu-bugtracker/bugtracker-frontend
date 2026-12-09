import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useGetBug } from '@/api/generated/bugs/bugs';
import { useGetProject } from '@/api/generated/projects/projects';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BUG_STATUS_BADGE_CLASS } from '@/lib/bug-ui';
import { BUG_STATUS_LABELS_RU } from '@/lib/permissions';

export const Route = createFileRoute(
  '/_authenticated/projects/$projectId/bugs/$bugId',
)({
  component: BugDetailsPlaceholderPage,
});

function BugDetailsPlaceholderPage() {
  const { projectId, bugId } = Route.useParams();
  const projectQuery = useGetProject(projectId);
  const bugQuery = useGetBug(bugId);

  const projectName = projectQuery.data?.name ?? 'Проект';
  const bug = bugQuery.data;

  return (
    <div className="p-6">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <nav
          aria-label="Хлебные крошки"
          className="flex items-center gap-1.5 text-xs text-muted-foreground"
        >
          <Link
            to="/projects/$projectId/bugs"
            params={{ projectId }}
            className="hover:text-foreground"
          >
            {projectName}
          </Link>
          <span>/</span>
          <Link
            to="/projects/$projectId/bugs"
            params={{ projectId }}
            className="hover:text-foreground"
          >
            Баги
          </Link>
          <span>/</span>
          <span>{bug?.key ?? bugId}</span>
        </nav>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-primary">
                {bug?.key ?? bugId}
              </p>
              <CardTitle className="text-xl">
                {bugQuery.isPending
                  ? 'Загрузка карточки бага…'
                  : (bug?.title ?? 'Карточка бага')}
              </CardTitle>
            </div>
            {bug?.status && (
              <Badge
                variant="outline"
                className={BUG_STATUS_BADGE_CLASS[bug.status]}
              >
                {BUG_STATUS_LABELS_RU[bug.status]}
              </Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Подробная карточка бага и переходы жизненного цикла будут
              реализованы на следующем шаге.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to="/projects/$projectId/bugs" params={{ projectId }}>
                <ArrowLeft className="size-4" />
                Вернуться к списку багов
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
