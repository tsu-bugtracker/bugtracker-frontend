import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Paperclip, Pencil, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetBugQueryKey,
  getListAttachmentsQueryKey,
  getListCommentsQueryKey,
  useCreateComment,
  useDeleteComment,
  useUpdateComment,
  useUploadAttachment,
} from '@/api/generated/bugs/bugs';
import type {
  BugHistoryEntryDto,
  CommentDto,
  ProjectDetailsDtoMyRole,
} from '@/api/generated/model';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { parseApiError } from '@/lib/api-error';
import {
  downloadAttachmentBlob,
  formatHistoryEntry,
  formatShortDateTime,
  formatShortName,
  getUserInitials,
  validateAttachmentFile,
} from '@/lib/bug-ui';
import { cn } from '@/lib/utils';

interface BugDiscussionSectionProps {
  bugId: string;
  activeTab: 'discussion' | 'history';
  onTabChange: (tab: 'discussion' | 'history') => void;
  comments: CommentDto[];
  commentsTotal: number;
  commentsLoading: boolean;
  historyEntries: BugHistoryEntryDto[];
  historyTotal: number;
  historyLoading: boolean;
  historyPage: number;
  historyTotalPages: number;
  onHistoryPageChange: (page: number) => void;
  currentUserId?: string;
  role?: ProjectDetailsDtoMyRole | null;
  isArchived: boolean;
  isClosed?: boolean;
}

export function BugDiscussionSection({
  bugId,
  activeTab,
  onTabChange,
  comments,
  commentsTotal,
  commentsLoading,
  historyEntries,
  historyTotal,
  historyLoading,
  historyPage,
  historyTotalPages,
  onHistoryPageChange,
  currentUserId,
  role,
  isArchived,
  isClosed = false,
}: BugDiscussionSectionProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const createCommentMutation = useCreateComment();
  const updateCommentMutation = useUpdateComment();
  const deleteCommentMutation = useDeleteComment();
  const uploadAttachmentMutation = useUploadAttachment();

  const [newCommentText, setNewCommentText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  const canComment =
    !isArchived && !isClosed && Boolean(role) && role !== 'OBSERVER';

  const handleAttachFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    for (const file of files) {
      const error = validateAttachmentFile(file);
      if (error) {
        toast.error(`${file.name}: ${error}`);
        continue;
      }
      setPendingFiles((prev) => [...prev, file]);
    }
  };

  const handleCreateComment = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newCommentText.trim();
    if (!trimmed) {
      toast.error('Введите текст комментария');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createCommentMutation.mutateAsync({
        bugId,
        data: { text: trimmed },
      });

      if (created.id && pendingFiles.length > 0) {
        for (const file of pendingFiles) {
          await uploadAttachmentMutation.mutateAsync({
            bugId,
            data: { file },
            params: { commentId: created.id },
          });
        }
      }

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListCommentsQueryKey(bugId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListAttachmentsQueryKey(bugId),
        }),
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bugId) }),
      ]);

      setNewCommentText('');
      setPendingFiles([]);
      toast.success('Комментарий добавлен');
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось отправить комментарий',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    const trimmed = editingText.trim();
    if (!trimmed) {
      toast.error('Текст комментария не может быть пустым');
      return;
    }
    try {
      await updateCommentMutation.mutateAsync({
        bugId,
        commentId,
        data: { text: trimmed },
      });
      await queryClient.invalidateQueries({
        queryKey: getListCommentsQueryKey(bugId),
      });
      setEditingId(null);
      setEditingText('');
      toast.success('Комментарий обновлён');
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось обновить комментарий',
      );
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteCommentMutation.mutateAsync({ bugId, commentId });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListCommentsQueryKey(bugId),
        }),
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bugId) }),
      ]);
      toast.success('Комментарий удалён');
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось удалить комментарий',
      );
    }
  };

  const tabsHeader = (
    <div className="flex items-center gap-5 border-b">
      <button
        type="button"
        onClick={() => onTabChange('discussion')}
        className={cn(
          '-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors',
          activeTab === 'discussion'
            ? 'border-primary text-foreground'
            : 'border-transparent text-muted-foreground hover:text-foreground',
        )}
      >
        Обсуждение · {commentsTotal}
      </button>
      <button
        type="button"
        onClick={() => onTabChange('history')}
        className={cn(
          '-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors',
          activeTab === 'history'
            ? 'border-primary text-foreground'
            : 'border-transparent text-muted-foreground hover:text-foreground',
        )}
      >
        История · {historyTotal}
      </button>
    </div>
  );

  return (
    <Card className="gap-4 py-5">
      {activeTab === 'history' && (
        <CardHeader>
          <CardTitle className="text-base">История изменений</CardTitle>
        </CardHeader>
      )}
      <CardContent className="space-y-4">
        {tabsHeader}

        {activeTab === 'discussion' ? (
          <div className="space-y-4">
            {commentsLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : comments.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Комментариев пока нет.
              </p>
            ) : (
              <div className="space-y-4">
                {comments.map((comment) => {
                  const isAuthor =
                    Boolean(currentUserId) &&
                    comment.author?.id === currentUserId;
                  const canEdit = !isArchived && isAuthor;
                  const canDelete =
                    !isArchived && (isAuthor || role === 'TEAM_LEAD');
                  const isEdited =
                    Boolean(comment.updatedAt) &&
                    Boolean(comment.createdAt) &&
                    comment.updatedAt !== comment.createdAt;
                  const isEditingThis = editingId === comment.id;

                  return (
                    <div
                      key={comment.id ?? comment.createdAt}
                      className="flex items-start gap-3"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                        {getUserInitials(comment.author)}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex min-h-5 flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-foreground">
                              {formatShortName(comment.author)}
                            </span>
                            <span className="text-muted-foreground">
                              {formatShortDateTime(comment.createdAt)}
                            </span>
                            {isEdited && (
                              <span className="text-muted-foreground">
                                (изменён)
                              </span>
                            )}
                          </div>

                          {(canEdit || canDelete) && !isEditingThis && (
                            <div className="-my-1 flex items-center gap-1">
                              {canEdit && comment.id && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  className="size-6"
                                  onClick={() => {
                                    setEditingId(comment.id ?? null);
                                    setEditingText(comment.text ?? '');
                                  }}
                                  aria-label="Редактировать комментарий"
                                >
                                  <Pencil className="size-3.5 text-muted-foreground" />
                                </Button>
                              )}
                              {canDelete && comment.id && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  className="size-6"
                                  disabled={deleteCommentMutation.isPending}
                                  onClick={() =>
                                    handleDeleteComment(comment.id as string)
                                  }
                                  aria-label="Удалить комментарий"
                                >
                                  <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                                </Button>
                              )}
                            </div>
                          )}
                        </div>

                        {isEditingThis && comment.id ? (
                          <div className="space-y-2">
                            <Textarea
                              rows={3}
                              value={editingText}
                              onChange={(event) =>
                                setEditingText(event.target.value)
                              }
                            />
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                disabled={updateCommentMutation.isPending}
                                onClick={() =>
                                  handleSaveEdit(comment.id as string)
                                }
                              >
                                Сохранить
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditingText('');
                                }}
                              >
                                Отмена
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm whitespace-pre-wrap text-foreground">
                            {comment.text}
                          </p>
                        )}

                        {(comment.attachments ?? []).length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {(comment.attachments ?? []).map((attachment) => (
                              <button
                                key={attachment.id ?? attachment.fileName}
                                type="button"
                                onClick={() => {
                                  if (attachment.id) {
                                    void downloadAttachmentBlob(
                                      attachment.id,
                                      attachment.fileName ?? 'attachment',
                                    );
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs text-foreground hover:bg-muted"
                              >
                                <Download className="size-3 text-primary" />
                                {attachment.fileName ?? 'attachment'}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {canComment ? (
              <form
                onSubmit={handleCreateComment}
                className="space-y-3 border-t pt-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="bug-comment-input">Комментарий</Label>
                  <Textarea
                    id="bug-comment-input"
                    rows={3}
                    className="min-h-20"
                    value={newCommentText}
                    onChange={(event) => setNewCommentText(event.target.value)}
                    placeholder="Введите сообщение команде..."
                  />
                </div>

                {pendingFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {pendingFiles.map((file, index) => (
                      <span
                        key={`${file.name}-${index}`}
                        className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs"
                      >
                        <Paperclip className="size-3 text-muted-foreground" />
                        {file.name}
                        <button
                          type="button"
                          onClick={() =>
                            setPendingFiles((prev) =>
                              prev.filter((_, i) => i !== index),
                            )
                          }
                          aria-label={`Убрать ${file.name}`}
                        >
                          <X className="size-3 text-muted-foreground" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" size="sm" disabled={submitting}>
                    {submitting ? 'Отправка…' : 'Отправить'}
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleAttachFiles}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip className="size-3.5" />
                    Прикрепить файл
                  </Button>
                </div>
              </form>
            ) : isArchived ? (
              <p className="border-t pt-3 text-xs text-muted-foreground">
                Проект в архиве: новые комментарии недоступны.
              </p>
            ) : isClosed ? (
              <p className="border-t pt-3 text-xs text-muted-foreground">
                Обсуждение закрыто — баг закрыт. Для новых сведений переоткройте
                баг или создайте связанный.
              </p>
            ) : (
              <p className="border-t pt-3 text-xs text-muted-foreground">
                Комментировать могут участники проекта. Наблюдатель может
                подписаться на изменения.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {historyLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : historyEntries.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                События истории отсутствуют.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-32">Время</TableHead>
                    <TableHead className="w-40">Автор</TableHead>
                    <TableHead>Событие</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historyEntries.map((entry) => (
                    <TableRow key={entry.id ?? entry.createdAt}>
                      <TableCell className="text-muted-foreground">
                        {formatShortDateTime(entry.createdAt)}
                      </TableCell>
                      <TableCell className="font-medium">
                        {entry.actor ? formatShortName(entry.actor) : 'Система'}
                      </TableCell>
                      <TableCell>{formatHistoryEntry(entry)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {historyTotalPages > 1 && (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Страница {historyPage + 1} из {historyTotalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={historyPage === 0}
                    onClick={() => onHistoryPageChange(historyPage - 1)}
                  >
                    Назад
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={historyPage + 1 >= historyTotalPages}
                    onClick={() => onHistoryPageChange(historyPage + 1)}
                  >
                    Вперёд
                  </Button>
                </div>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Журнал только для чтения. Новые действия добавляются отдельными
              событиями.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
