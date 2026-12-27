'use client';

import { useParams, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import AppShell from '@/components/layout/app-shell';
import {
  useWorkspaceContext,
  WorkspaceProvider,
} from '@/components/layout/workspace-context';

function WorkspaceLayoutFrame({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const ctx = useWorkspaceContext();
  const base = `/workspaces/${workspaceId}`;
  const isMapRoute = pathname === `${base}/map` || pathname.startsWith(`${base}/map/`);

  return (
    <AppShell workspaceId={workspaceId} workspace={ctx?.workspace ?? null} fullBleed={isMapRoute}>
      {children}
    </AppShell>
  );
}

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;

  return (
    <WorkspaceProvider workspaceId={workspaceId}>
      <WorkspaceLayoutFrame workspaceId={workspaceId}>{children}</WorkspaceLayoutFrame>
    </WorkspaceProvider>
  );
}
