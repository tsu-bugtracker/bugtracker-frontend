import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';

interface AuthCardLayoutProps {
  children: ReactNode;
}

export function AuthCardLayout({ children }: AuthCardLayoutProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-muted/30 p-4">
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
          bt
        </span>
        <span className="text-xl font-semibold tracking-tight">BugTrack</span>
      </div>

      <Card className="w-full max-w-md rounded-2xl shadow-sm">{children}</Card>

      <p className="text-center text-xs text-muted-foreground">
        BugTrack · Для команд учебных проектов · 2026
      </p>
    </main>
  );
}
