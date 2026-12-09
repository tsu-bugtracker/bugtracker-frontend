import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Paperclip, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGetBugQueryKey,
  getListAttachmentsQueryKey,
  useDeleteAttachment,
  useUploadAttachment,
} from '@/api/generated/bugs/bugs';
import type { AttachmentDto } from '@/api/generated/model';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { parseApiError } from '@/lib/api-error';
import {
  downloadAttachmentBlob,
  formatFileSize,
  formatShortDateTime,
  formatShortName,
  validateAttachmentFile,
} from '@/lib/bug-ui';

interface BugAttachmentsCardProps {
  bugId: string;
  attachments: AttachmentDto[];
  isLoading: boolean;
  canUpload: boolean;
  canDeleteAttachment: (attachment: AttachmentDto) => boolean;
}

export function BugAttachmentsCard({
  bugId,
  attachments,
  isLoading,
  canUpload,
  canDeleteAttachment,
}: BugAttachmentsCardProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadMutation = useUploadAttachment();
  const deleteMutation = useDeleteAttachment();

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const handleDownloadOne = async (attachment: AttachmentDto) => {
    if (!attachment.id) {
      return;
    }
    setDownloadingId(attachment.id);
    try {
      await downloadAttachmentBlob(
        attachment.id,
        attachment.fileName ?? 'attachment',
      );
    } catch (error) {
      toast.error(parseApiError(error).message || 'Не удалось скачать файл');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadAll = async () => {
    if (attachments.length === 0) {
      return;
    }
    setDownloadingAll(true);
    try {
      for (const attachment of attachments) {
        if (!attachment.id) {
          continue;
        }
        await downloadAttachmentBlob(
          attachment.id,
          attachment.fileName ?? 'attachment',
        );
      }
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось скачать вложения',
      );
    } finally {
      setDownloadingAll(false);
    }
  };

  const handleFilesSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) {
      return;
    }

    let uploadedCount = 0;
    for (const file of files) {
      const validationError = validateAttachmentFile(file);
      if (validationError) {
        toast.error(`${file.name}: ${validationError}`);
        continue;
      }
      try {
        await uploadMutation.mutateAsync({
          bugId,
          data: { file },
        });
        uploadedCount += 1;
      } catch (error) {
        toast.error(
          `${file.name}: ${parseApiError(error).message || 'ошибка загрузки'}`,
        );
      }
    }

    if (uploadedCount > 0) {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListAttachmentsQueryKey(bugId),
        }),
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bugId) }),
      ]);
      toast.success(
        uploadedCount === 1
          ? 'Файл прикреплён'
          : `Прикреплено файлов: ${uploadedCount}`,
      );
    }
  };

  const handleDelete = async (attachment: AttachmentDto) => {
    if (!attachment.id) {
      return;
    }
    try {
      await deleteMutation.mutateAsync({ attachmentId: attachment.id });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListAttachmentsQueryKey(bugId),
        }),
        queryClient.invalidateQueries({ queryKey: getGetBugQueryKey(bugId) }),
      ]);
      toast.success('Вложение удалено');
    } catch (error) {
      toast.error(
        parseApiError(error).message || 'Не удалось удалить вложение',
      );
    }
  };

  return (
    <Card className="gap-4 py-5">
      <CardHeader>
        <CardTitle className="text-base">Доказательства дефекта</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : attachments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Вложения не прикреплены.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Файл</TableHead>
                <TableHead>Загрузил</TableHead>
                <TableHead>Размер</TableHead>
                <TableHead className="w-20 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {attachments.map((attachment) => (
                <TableRow key={attachment.id ?? attachment.fileName}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">
                        {attachment.fileName ?? 'attachment'}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatShortName(attachment.uploadedBy)} ·{' '}
                    {formatShortDateTime(attachment.createdAt)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {typeof attachment.sizeBytes === 'number'
                      ? formatFileSize(attachment.sizeBytes)
                      : '—'}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={downloadingId === attachment.id}
                        onClick={() => handleDownloadOne(attachment)}
                        aria-label={`Скачать ${attachment.fileName ?? 'файл'}`}
                      >
                        <Download className="size-4 text-primary" />
                      </Button>
                      {canDeleteAttachment(attachment) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={deleteMutation.isPending}
                          onClick={() => handleDelete(attachment)}
                          aria-label={`Удалить ${attachment.fileName ?? 'файл'}`}
                        >
                          <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {(attachments.length > 0 || canUpload) && (
          <div className="flex flex-wrap items-center gap-2">
            {attachments.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={downloadingAll}
                onClick={handleDownloadAll}
              >
                {downloadingAll ? 'Скачивание…' : 'Скачать вложения'}
              </Button>
            )}
            {canUpload && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleFilesSelected}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip className="size-3.5" />
                  {uploadMutation.isPending ? 'Загрузка…' : 'Добавить файл'}
                </Button>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
