'use client';

import {
  ChartNoAxesColumn,
  House,
  Lock,
  Map,
  MapPinned,
  Settings,
  Users,
  ArrowLeft,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

interface AppShellProps {
  workspaceId: string;
  children: ReactNode;
  fullBleed?: boolean;
}

export default function AppShell({ workspaceId, children, fullBleed = false }: AppShellProps) {
  const pathname = usePathname();
  const base = `/workspaces/${workspaceId}`;

  const navItems = [
    { href: `${base}/map`, label: 'Peta', icon: Map },
    { href: `${base}/houses`, label: 'Rumah', icon: House },
    { href: `${base}/people`, label: 'Warga', icon: Users },
    { href: `${base}/insights`, label: 'Progres', icon: ChartNoAxesColumn },
    { href: `${base}/settings`, label: 'Pengaturan', icon: Settings },
  ];

  function isActive(href: string): boolean {
    if (href.endsWith('/settings') && pathname.startsWith(`${base}/areas`)) return true;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground min-[621px]:flex-row">
      {/* Desktop (>790px: 172px) & Tablet compact (621-790px: 60px) sidebar */}
      <aside
        aria-label="Navigasi ruang kerja"
        className="hidden shrink-0 border-r border-border bg-surface min-[621px]:flex min-[621px]:w-[60px] min-[621px]:flex-col min-[791px]:w-[172px]"
      >
        <div className="flex h-14 items-center gap-2 border-b border-border px-3 min-[791px]:px-4">
          <MapPinned className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          <span className="hidden truncate text-[15px] font-semibold tracking-tight text-foreground min-[791px]:inline">
            PetaWarga
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-2" aria-label="Menu utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                className={`flex min-h-[40px] items-center justify-center gap-2.5 rounded-[8px] px-2.5 text-[13px] font-medium transition-colors min-[791px]:justify-start ${
                  active
                    ? 'bg-accent-surface text-accent font-semibold'
                    : 'text-muted-foreground hover:bg-background hover:text-foreground'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="hidden truncate min-[791px]:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-1 border-t border-border p-2">
          <Link
            href="/workspaces"
            aria-label="Semua Ruang Kerja"
            title="Semua Ruang Kerja"
            className="flex min-h-[36px] items-center justify-center gap-2 rounded-[8px] px-2.5 text-[12px] text-muted-foreground hover:bg-background hover:text-foreground min-[791px]:justify-start"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden truncate min-[791px]:inline">Ruang Kerja</span>
          </Link>
          <Link
            href="/privacy"
            aria-label="Privasi"
            title="Privasi"
            className="flex min-h-[36px] items-center justify-center gap-2 rounded-[8px] px-2.5 text-[12px] text-muted-foreground hover:bg-background hover:text-foreground min-[791px]:justify-start"
          >
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden truncate min-[791px]:inline">Privat</span>
          </Link>
        </div>
      </aside>

      {/* Mobile (<=620px) compact horizontal header + scrollable nav */}
      <header className="border-b border-border bg-surface min-[621px]:hidden">
        <div className="flex h-12 items-center justify-between px-3">
          <Link
            href="/workspaces"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-foreground"
          >
            <MapPinned className="h-5 w-5 text-accent" aria-hidden="true" />
            <span>PetaWarga</span>
          </Link>
          <Link
            href="/privacy"
            aria-label="Pemberitahuan Privasi"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-[8px] px-2 text-[12px] font-medium text-muted-foreground hover:text-foreground"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Privat</span>
          </Link>
        </div>
        <nav
          aria-label="Menu utama"
          className="flex gap-1 overflow-x-auto border-t border-border px-2 py-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium whitespace-nowrap ${
                  active
                    ? 'bg-accent-surface text-accent font-semibold'
                    : 'text-muted-foreground hover:bg-background hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <div className={`min-w-0 flex-1 ${fullBleed ? 'flex flex-col' : 'px-4 py-5 sm:px-6'}`}>
        {children}
      </div>
    </div>
  );
}
