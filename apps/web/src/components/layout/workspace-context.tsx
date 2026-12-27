'use client';

import type { WorkspaceDto } from '@petawarga/contracts';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { ApiClientError, listWorkspaces } from '@/lib/api-client';

interface WorkspaceContextValue {
  workspace: WorkspaceDto | null;
  loading: boolean;
  setWorkspace: (next: WorkspaceDto | null) => void;
  refreshWorkspace: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}) {
  const [workspace, setWorkspace] = useState<WorkspaceDto | null>(null);
  const [loading, setLoading] = useState(true);

  const loadWorkspace = useCallback(async (): Promise<void> => {
    try {
      const list = await listWorkspaces();
      const found = list.find((w) => w.id === workspaceId) ?? null;
      setWorkspace(found);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setWorkspace(null);
      }
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void listWorkspaces()
      .then((list) => {
        if (!active) return;
        const found = list.find((w) => w.id === workspaceId) ?? null;
        setWorkspace(found);
      })
      .catch(() => {
        if (active) setWorkspace(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      workspace,
      loading,
      setWorkspace,
      refreshWorkspace: loadWorkspace,
    }),
    [workspace, loading, loadWorkspace],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceContext(): WorkspaceContextValue | null {
  return useContext(WorkspaceContext);
}
