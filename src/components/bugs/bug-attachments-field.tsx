import { useRef, useState } from 'react';
import { AlertCircle, FileText, Paperclip, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatFileSize, validateAttachmentFile } from '@/lib/bug-ui';
import { cn } from '@/lib/utils';

export interface PendingAttachmentItem {
  id: string;
  file: File;
  error: string | null;
}

interface BugAttachmentsFieldProps {
  items: PendingAttachmentItem[];
  onChange: (items: PendingAttachmentItem[]) => void;
  submitAttempted?: boolean;
}

export function BugAttachmentsField({
  items,
  onChange,
  submitAttempted = false,
}: BugAttachmentsFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetIdRef = useRef<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const invalidItems = items.filter((item) => item.error !== null);
  const validItems = items.filter((item) => item.error === null);

  const appendFiles = (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }

    const replaceId = replaceTargetIdRef.current;
    replaceTargetIdRef.current = null;

    if (replaceId) {
      const replacement = files[0];
      onChange(
        items.map((item) =>
          item.id === replaceId
            ? {
                id: `${replacement.name}-${Date.now()}`,
                file: replacement,
                error: validateAttachmentFile(replacement),
              }
            : item,
        ),
      );
      return;
    }

    const next: PendingAttachmentItem[] = Array.from(files).map((file, i) => ({
      id: `${file.name}-${file.size}-${Date.now()}-${i}`,
      file,
      error: validateAttachmentFile(file),
    }));

    onChange([...items, ...next]);
  };

  const removeItem = (id: string) => {
    if (replaceTargetIdRef.current === id) {
      replaceTargetIdRef.current = null;
    }
    onChange(items.filter((item) => item.id !== id));
  };

  const triggerReplace = (id: string) => {
    replaceTargetIdRef.current = id;
    inputRef.current?.click();
  };

  return (
    <div className="space-y-3">
      {invalidItems.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
            <AlertCircle className="size-3.5 shrink-0" />
            {invalidItems.length}{' '}
            {invalidItems.length === 1
              ? 'файл не прикреплён — исправьте или удалите его.'
              : 'файла не прикреплены — исправьте или удалите их.'}
          </p>

          {invalidItems.map((item) => {
            const isSizeError = item.error === 'превышен лимит 20 МБ';
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-sm"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-red-700">
                      {item.file.name} · {formatFileSize(item.file.size)} —{' '}
                      {item.error}
                    </p>
                    <p className="text-xs text-red-600/90">
                      {isSizeError
                        ? 'Сожмите файл или разбейте на части.'
                        : 'Разрешены png, jpg, mp4, txt, log, pdf, zip.'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {isSizeError && (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto shrink-0 p-0 text-xs text-red-700"
                      onClick={() => triggerReplace(item.id)}
                    >
                      Заменить
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto shrink-0 p-0 text-xs text-red-700"
                    onClick={() => removeItem(item.id)}
                  >
                    Удалить
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {submitAttempted && invalidItems.length > 0 && (
        <p className="text-xs text-red-600">
          Удалите или замените некорректные файлы перед отправкой.
        </p>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          appendFiles(e.dataTransfer.files);
        }}
        className={cn(
          'flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors',
          isDragging
            ? 'border-primary bg-blue-50/50'
            : invalidItems.length > 0
              ? 'border-red-300 bg-red-50/20'
              : 'border-border bg-muted/20',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".png,.jpg,.jpeg,.mp4,.txt,.log,.pdf,.zip"
          className="hidden"
          onChange={(e) => {
            appendFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Paperclip className="size-4" />
          <span>Перетащите файлы или</span>
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={() => {
              replaceTargetIdRef.current = null;
              inputRef.current?.click();
            }}
          >
            выберите
          </button>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          png, jpg, mp4, txt, log, pdf, zip · до 20 МБ
        </p>
      </div>

      {validItems.length > 0 && (
        <div className="space-y-2">
          {validItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-lg border bg-card px-3.5 py-2.5 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate font-medium">{item.file.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatFileSize(item.file.size)}
                </span>
              </div>
              <button
                type="button"
                aria-label={`Удалить ${item.file.name}`}
                className="text-muted-foreground transition-colors hover:text-foreground"
                onClick={() => removeItem(item.id)}
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
