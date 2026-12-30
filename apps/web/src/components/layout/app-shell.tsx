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
import { type ReactNode } from 'react';
import { BrandLogo, BrandMark } from '@/components/ui/brand-logo';
import { useI18n } from '@/lib/i18n';

type WorkspaceSummary = Pick<WorkspaceDto, 'name' | 'visibility' | 'role'> & {
  pendingIncidentCount?: number;
};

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
  badgeCount?: number;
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
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const base = `/workspaces/${workspaceId}`;
  const workspace = workspaceProp ?? null;
  const pendingIncidents = workspace?.pendingIncidentCount ?? 0;

  const formatVis = (v: WorkspaceSummary['visibility']): string =>
    v === 'SHARED' ? t('visShared') : v === 'COMMUNITY' ? t('visCommunity') : t('visPrivate');
  const formatRol = (r: WorkspaceSummary['role']): string =>
    r === 'OWNER'
      ? t('roleOwner')
      : r === 'ADMIN'
        ? t('roleAdmin')
        : r === 'EDITOR'
          ? t('roleEditor')
          : t('roleViewer');

  const navGroups: NavGroup[] = [
    {
      title: t('navGroupExplore'),
      items: [
        { href: `${base}/map`, label: t('navMap'), icon: Map, badgeCount: pendingIncidents },
        { href: `${base}/houses`, label: t('navHouses'), icon: House },
        { href: `${base}/people`, label: t('navPeople'), icon: Users },
        { href: `${base}/insights`, label: t('navInsights'), icon: ChartNoAxesColumn },
      ],
    },
    {
      title: t('navGroupWorkspace'),
      items: [
        { href: `${base}/areas`, label: t('navAreas'), icon: MapPinned },
        { href: `${base}/settings`, label: t('navSettings'), icon: Settings },
      ],
    },
  ];

  // 5 primary thumb-zone tabs on mobile (<=620px) so every tab gets >=64px width even at 320px.
  // Areas stays 1-tap reachable in the slim top bar (and from Settings).
  const mobileBottomNavItems: NavItem[] = [
    { href: `${base}/map`, label: t('navMap'), icon: Map, badgeCount: pendingIncidents },
    { href: `${base}/houses`, label: t('navHouses'), icon: House },
    { href: `${base}/people`, label: t('navPeople'), icon: Users },
    { href: `${base}/insights`, label: t('navInsights'), icon: ChartNoAxesColumn },
    { href: `${base}/settings`, label: t('navSettings'), icon: Settings },
  ];

  function isActive(href: string): boolean {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Fixed Desktop (>790px: 228px) & Tablet compact (621-790px: 68px) sidebar */}
      <aside
        aria-label={t('navWorkspaceAria')}
        className="hidden shrink-0 border-r border-border bg-surface min-[621px]:fixed min-[621px]:inset-y-0 min-[621px]:left-0 min-[621px]:z-20 min-[621px]:flex min-[621px]:w-[68px] min-[621px]:flex-col min-[791px]:w-[228px]"
      >
        {/* Brand header */}
        <div className="flex h-14 shrink-0 items-center justify-center border-b border-border px-2.5 min-[791px]:justify-start min-[791px]:px-4">
          <Link
            href="/workspaces"
            aria-label={isEn ? 'PetaWarga — All workspaces' : 'PetaWarga — Semua workspace'}
            className="pw-pressable inline-flex items-center rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            <span className="min-[791px]:hidden">
              <BrandMark className="h-7 w-7" />
            </span>
            <span className="hidden min-[791px]:inline-flex">
              <BrandLogo size="sm" />
            </span>
          </Link>
        </div>

        {/* Active workspace context card (desktop, fixed min-height to prevent layout shift) */}
        <div className="hidden shrink-0 border-b border-border px-3 py-3 min-[791px]:block">
          <Link
            href="/workspaces"
            title={t('switchWorkspaceTitle')}
            className="pw-pressable group flex min-h-[68px] flex-col justify-center rounded-[10px] border border-border bg-background/70 px-3 py-2.5 hover:border-accent/40 hover:bg-accent-surface/50"
          >
            {workspace ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-[13px] font-semibold text-foreground">
                    {workspace.name}
                  </p>
                  <ArrowLeftRight
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-accent"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium">
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-surface px-2 py-0.5 text-accent">
                    {workspace.visibility === 'SHARED' ? (
                      <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    {formatVis(workspace.visibility)}
                  </span>
                  <span className="truncate text-muted-foreground">
                    {formatRol(workspace.role)}
                  </span>
                </div>
              </>
            ) : (
              <div aria-hidden="true" className="space-y-2">
                <div className="pw-skeleton h-3.5 w-28 rounded" />
                <div className="pw-skeleton h-4 w-20 rounded-full" />
              </div>
            )}
          </Link>
        </div>

        {/* Grouped navigation */}
        <nav
          className="flex-1 overflow-y-auto px-2.5 py-3 min-[791px]:space-y-4 min-[791px]:px-3"
          aria-label={t('navMainAria')}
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
              <p className="mb-1.5 hidden px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase min-[791px]:block">
                {group.title}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  const hasBadge = (item.badgeCount ?? 0) > 0;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-label={item.label}
                        aria-current={active ? 'page' : undefined}
                        title={item.label}
                        className={`pw-pressable relative flex min-h-[42px] items-center justify-center gap-2.5 rounded-[10px] border px-2.5 text-[13px] min-[791px]:justify-start min-[791px]:px-3 ${
                          active
                            ? 'border-accent/55 bg-accent-surface font-semibold text-foreground shadow-[var(--pw-shadow-sm)]'
                            : 'border-transparent font-medium text-muted-foreground hover:bg-surface-muted/70 hover:text-foreground'
                        }`}
                      >
                        <Icon
                          className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                            active ? 'text-accent' : 'text-muted-foreground'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="hidden flex-1 truncate min-[791px]:inline">
                          {item.label}
                        </span>
                        {hasBadge && (
                          <span
                            aria-label={
                              isEn
                                ? `${item.badgeCount} pending reports`
                                : `${item.badgeCount} laporan menunggu`
                            }
                            className="pw-badge-pulse hidden min-w-[20px] items-center justify-center rounded-full bg-destructive px-1.5 py-0.5 text-[11px] leading-none font-bold tabular-nums text-destructive-foreground min-[791px]:inline-flex"
                          >
                            {item.badgeCount}
                          </span>
                        )}
                        {hasBadge && (
                          <span
                            aria-hidden="true"
                            className="pw-badge-pulse absolute top-2 right-2 h-2 w-2 rounded-full bg-destructive min-[791px]:hidden"
                          />
                        )}
                        {active && !hasBadge && (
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
            aria-label={t('navAllWorkspaces')}
            title={t('navAllWorkspaces')}
            className="pw-pressable flex min-h-[38px] items-center justify-center gap-2.5 rounded-[8px] px-2.5 text-[12px] font-medium text-muted-foreground hover:bg-surface-muted/70 hover:text-foreground min-[791px]:justify-start min-[791px]:px-3"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden truncate min-[791px]:inline">{t('navAllWorkspaces')}</span>
          </Link>
          <Link
            href="/privacy"
            aria-label={t('navPrivacyData')}
            title={t('navPrivacyData')}
            className="pw-pressable flex min-h-[38px] items-center justify-center gap-2.5 rounded-[8px] px-2.5 text-[12px] font-medium text-muted-foreground hover:bg-surface-muted/70 hover:text-foreground min-[791px]:justify-start min-[791px]:px-3"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden truncate min-[791px]:inline">{t('navPrivacyData')}</span>
          </Link>
        </div>
      </aside>

      {/* Mobile (<=620px) slim top context bar — reclaims vertical space; primary nav moves to Thumb Zone bottom bar */}
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-md min-[621px]:hidden">
        <div className="flex h-12 items-center justify-between gap-2 px-3">
          <Link
            href="/workspaces"
            className="pw-pressable inline-flex min-h-[44px] min-w-0 items-center gap-2"
            aria-label={isEn ? 'PetaWarga — All workspaces' : 'PetaWarga — Semua workspace'}
          >
            <BrandLogo size="sm" />
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            {workspace && (
              <span className="inline-flex max-w-[116px] items-center gap-1 truncate rounded-full bg-accent-surface px-2.5 py-0.5 text-[12px] font-medium text-accent">
                {workspace.visibility === 'SHARED' ? (
                  <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{formatVis(workspace.visibility)}</span>
              </span>
            )}
            <Link
              href={`${base}/areas`}
              aria-label={t('navAreas')}
              aria-current={isActive(`${base}/areas`) ? 'page' : undefined}
              title={t('navAreas')}
              className={`pw-pressable inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] ${
                isActive(`${base}/areas`)
                  ? 'bg-accent-surface text-accent'
                  : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
              }`}
            >
              <MapPinned className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/privacy"
              aria-label={t('privacyNoticeLink')}
              title={t('privacyNoticeLink')}
              className="pw-pressable inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <div
        className={`min-w-0 flex-1 min-[621px]:pl-[68px] min-[791px]:pl-[228px] ${
          fullBleed ? 'flex flex-col' : ''
        }`}
      >
        <div
          className={
            fullBleed
              ? 'flex min-w-0 flex-1 flex-col pb-[calc(var(--pw-bottom-nav-height)+env(safe-area-inset-bottom))] min-[621px]:pb-0'
              : 'px-4 pt-5 pb-[calc(var(--pw-bottom-nav-height)+1.5rem+env(safe-area-inset-bottom))] sm:px-6 min-[621px]:py-6 min-[621px]:pb-8'
          }
        >
          {children}
        </div>
      </div>

      {/* Mobile (<=620px) Thumb-Zone Fixed Bottom Navigation Bar */}
      <nav
        aria-label={t('navMainAria')}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_-8px_rgba(23,46,38,0.12)] backdrop-blur-md min-[621px]:hidden"
      >
        <ul className="grid h-[var(--pw-bottom-nav-height)] grid-cols-5 items-stretch px-1">
          {mobileBottomNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const hasBadge = (item.badgeCount ?? 0) > 0;
            return (
              <li key={item.href} className="min-w-0">
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`pw-pressable relative flex h-full w-full flex-col items-center justify-center gap-1 rounded-[10px] px-1 text-[11px] leading-[13px] transition-colors ${
                    active ? 'font-semibold text-accent' : 'font-medium text-muted-foreground'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-1/2 h-[3px] w-7 -translate-x-1/2 rounded-b-full bg-accent"
                    />
                  )}
                  <span
                    className={`relative flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                      active ? 'bg-accent-surface text-accent' : ''
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                    {hasBadge && (
                      <span
                        aria-hidden="true"
                        className="pw-badge-pulse absolute top-0.5 right-2 h-2 w-2 rounded-full bg-destructive ring-2 ring-surface"
                      />
                    )}
                  </span>
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
