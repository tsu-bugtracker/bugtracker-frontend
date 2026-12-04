import { AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export function EmailLimitAlert() {
  return (
    <Alert variant="destructive">
      <AlertTriangle />
      <AlertTitle>Достигнут лимит отправки писем</AlertTitle>
      <AlertDescription>
        Не более 5 писем в час. Попробуйте отправить письмо позже.
      </AlertDescription>
    </Alert>
  );
}
