'use client';

import type { WorkspaceDto } from '@petawarga/contracts';
import {
  ArrowLeft,
  ArrowLeftRight,
  ChartNoAxesColumn,
  House,
  Lock,
  Map,
  MapPinned,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { BrandLogo, BrandMark } from '@/components/ui/brand-logo';
import { listWorkspaces } from '@/lib/api-client';
import { formatRole, formatWorkspaceVisibility } from '@/lib/labels';

type WorkspaceSummary = Pick<WorkspaceDto, 'name' | 'visibility' | 'role'>;

interface AppShellProps {
  workspaceId: string;
  children: ReactNode;
  fullBleed?: boolean;
  /** Optional preloaded workspace summary to avoid extra fetch & reflect live updates. */
  workspace?: WorkspaceSummary | null;
}

interface NavItem {
  href: string;
  label: string;
  icon: typeof Map;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export default function AppShell({
  workspaceId,
  children,
  fullBleed = false,
  workspace: workspaceProp,
}: AppShellProps) {
  const pathname = usePathname();
  const base = `/workspaces/${workspaceId}`;
  const [fetchedWorkspace, setFetchedWorkspace] = useState<WorkspaceSummary | null>(null);

  useEffect(() => {
    if (workspaceProp !== undefined) return;
    let active = true;
    void listWorkspaces()
      .then((list) => {
        if (!active) return;
        const found = list.find((w) => w.id === workspaceId);
        setFetchedWorkspace(
          found ? { name: found.name, visibility: found.visibility, role: found.role } : null,
        );
      })
      .catch(() => {
        if (active) setFetchedWorkspace(null);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, workspaceProp]);

  const workspace = workspaceProp !== undefined ? workspaceProp : fetchedWorkspace;

  const navGroups: NavGroup[] = [
    {
      title: 'Eksplorasi',
      items: [
        { href: `${base}/map`, label: 'Peta', icon: Map },
        { href: `${base}/houses`, label: 'Rumah', icon: House },
        { href: `${base}/people`, label: 'Warga', icon: Users },
        { href: `${base}/insights`, label: 'Progres', icon: ChartNoAxesColumn },
      ],
    },
    {
      title: 'Ruang Kerja',
      items: [
        { href: `${base}/areas`, label: 'Area & Batas', icon: MapPinned },
        { href: `${base}/settings`, label: 'Pengaturan', icon: Settings },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((group) => group.items);

  function isActive(href: string): boolean {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Fixed Desktop (>790px: 228px) & Tablet compact (621-790px: 68px) sidebar */}
      <aside
        aria-label="Navigasi ruang kerja"
        className="hidden shrink-0 border-r border-border bg-surface min-[621px]:fixed min-[621px]:inset-y-0 min-[621px]:left-0 min-[621px]:z-20 min-[621px]:flex min-[621px]:w-[68px] min-[621px]:flex-col min-[791px]:w-[228px]"
      >
        {/* Brand header */}
        <div className="flex h-14 shrink-0 items-center justify-center border-b border-border px-2.5 min-[791px]:justify-start min-[791px]:px-4">
          <Link
            href="/workspaces"
            aria-label="PetaWarga — Semua ruang kerja"
            className="inline-flex items-center rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            <span className="min-[791px]:hidden">
              <BrandMark className="h-7 w-7" />
            </span>
            <span className="hidden min-[791px]:inline-flex">
              <BrandLogo size="sm" />
            </span>
          </Link>
        </div>

        {/* Active workspace context card (desktop) */}
        <div className="hidden shrink-0 border-b border-border px-3 py-3 min-[791px]:block">
          <Link
            href="/workspaces"
            title="Ganti ruang kerja"
            className="group block rounded-[10px] border border-border bg-background/70 px-3 py-2.5 transition-colors hover:border-accent/40 hover:bg-accent-surface/50"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate text-[13px] font-semibold text-foreground">
                {workspace?.name ?? 'Memuat ruang kerja...'}
              </p>
              <ArrowLeftRight
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-accent"
                aria-hidden="true"
              />
            </div>
            {workspace && (
              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-surface px-2 py-0.5 text-accent">
                  {workspace.visibility === 'SHARED' ? (
                    <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  {formatWorkspaceVisibility(workspace.visibility)}
                </span>
                <span className="truncate text-muted-foreground">{formatRole(workspace.role)}</span>
              </div>
            )}
          </Link>
        </div>

        {/* Grouped navigation */}
        <nav
          className="flex-1 overflow-y-auto px-2.5 py-3 min-[791px]:space-y-4 min-[791px]:px-3"
          aria-label="Menu utama"
        >
          {navGroups.map((group, groupIndex) => (
            <div
              key={group.title}
              className={
                groupIndex > 0
                  ? 'mt-2 border-t border-border pt-2 min-[791px]:mt-0 min-[791px]:border-t-0 min-[791px]:pt-0'
                  : ''
              }
            >
              <p className="mb-1.5 hidden px-2.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase min-[791px]:block">
                {group.title}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-label={item.label}
                        aria-current={active ? 'page' : undefined}
                        title={item.label}
                        className={`flex min-h-[42px] items-center justify-center gap-2.5 rounded-[12px] border px-2.5 text-[13px] transition-colors min-[791px]:justify-start min-[791px]:px-3 ${
                          active
                            ? 'border-accent/60 bg-accent-surface font-semibold text-foreground ring-[3px] ring-focus-ring/25'
                            : 'border-transparent font-medium text-muted-foreground hover:bg-background hover:text-foreground'
                        }`}
                      >
                        <Icon
                          className={`h-[18px] w-[18px] shrink-0 ${
                            active ? 'text-accent' : 'text-muted-foreground'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="hidden flex-1 truncate min-[791px]:inline">
                          {item.label}
                        </span>
                        {active && (
                          <span
                            aria-hidden="true"
                            className="hidden h-2 w-2 shrink-0 rounded-full bg-accent min-[791px]:inline-block"
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Anchored footer utility links */}
        <div className="shrink-0 space-y-1 border-t border-border p-2.5 min-[791px]:p-3">
          <Link
            href="/workspaces"
            aria-label="Semua ruang kerja"
            title="Semua ruang kerja"
            className="flex min-h-[38px] items-center justify-center gap-2.5 rounded-[8px] px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground min-[791px]:justify-start min-[791px]:px-3"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden truncate min-[791px]:inline">Semua ruang kerja</span>
          </Link>
          <Link
            href="/privacy"
            aria-label="Privasi & Data"
            title="Privasi & Data"
            className="flex min-h-[38px] items-center justify-center gap-2.5 rounded-[8px] px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground min-[791px]:justify-start min-[791px]:px-3"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden truncate min-[791px]:inline">Privasi &amp; Data</span>
          </Link>
        </div>
      </aside>

      {/* Mobile (<=620px) compact horizontal header + scrollable nav */}
      <header className="border-b border-border bg-surface min-[621px]:hidden">
        <div className="flex h-12 items-center justify-between gap-2 px-3">
          <Link
            href="/workspaces"
            className="inline-flex min-h-[44px] min-w-0 items-center gap-2"
            aria-label="PetaWarga — Semua ruang kerja"
          >
            <BrandLogo size="sm" />
          </Link>
          <div className="flex shrink-0 items-center gap-1.5">
            {workspace && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-surface px-2 py-0.5 text-[11px] font-medium text-accent">
                {workspace.visibility === 'SHARED' ? (
                  <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                {formatWorkspaceVisibility(workspace.visibility)}
              </span>
            )}
            <Link
              href="/privacy"
              aria-label="Pemberitahuan Privasi"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] text-muted-foreground hover:bg-background hover:text-foreground"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
        <nav
          aria-label="Menu utama"
          className="flex gap-1.5 overflow-x-auto border-t border-border px-2.5 py-2"
        >
          {allNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] whitespace-nowrap transition-colors ${
                  active
                    ? 'border-accent/60 bg-accent-surface font-semibold text-foreground ring-2 ring-focus-ring/25'
                    : 'border-transparent font-medium text-muted-foreground hover:bg-background hover:text-foreground'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : 'text-muted-foreground'}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="ml-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                  />
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      <div
        className={`min-w-0 flex-1 min-[621px]:pl-[68px] min-[791px]:pl-[228px] ${
          fullBleed ? 'flex flex-col' : ''
        }`}
      >
        <div className={fullBleed ? 'flex min-w-0 flex-1 flex-col' : 'px-4 py-5 sm:px-6'}>
          {children}
        </div>
      </div>
    </div>
  );
}
