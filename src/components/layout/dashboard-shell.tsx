'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  CreditCard,
  DoorOpen,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  PackagePlus,
  ShieldCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { APPWRITE_CONFIG } from '@/lib/appwrite';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { AdminUserIdBadgeDialog } from '@/components/shared/user-handle-self-service';
import { AccountAvatar } from '@/components/shared/account-avatar';
import { AccountSettingsDialog } from '@/components/shared/account-settings-dialog';
import { cn, getAppwriteErrorMessage } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/rooms', label: 'Rooms', icon: DoorOpen },
  { href: '/tenants', label: 'Tenants', icon: Users },
  { href: '/addons', label: 'Add-ons', icon: PackagePlus },
  { href: '/tickets', label: 'Tickets', icon: Wrench },
  { href: '/announcements', label: 'Announcements', icon: Megaphone },
  { href: '/payments', label: 'Payments', icon: CreditCard },
] as const;

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, userHandle, adminTeam, staffTeam, capabilities, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
      toast.success('Signed out.');
      router.replace('/login');
    } catch (error) {
      toast.error(getAppwriteErrorMessage(error, 'Failed to sign out.'));
    } finally {
      setSigningOut(false);
    }
  }

  function isActive(href: string) {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-transform duration-200 hover:scale-105">
          <Building2 className="size-4" />
        </div>
        <div className="min-w-0">
          <div className="truncate font-serif text-base font-medium tracking-tight text-foreground">
            Kosan Desk
          </div>
          <div className="truncate text-xs text-muted-foreground">Boarding-house Ops</div>
        </div>
      </div>

      <Separator />

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'group flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 active:scale-[0.98]',
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent/20 hover:text-foreground'
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="size-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3">
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="flex items-center gap-2.5">
            <AccountAvatar
              avatarFileId={userHandle?.avatarFileId}
              name={user?.name}
              email={user?.email}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <ShieldCheck className="size-3.5 shrink-0" />
                <span className="truncate">
                  {capabilities.isStaff
                    ? staffTeam?.name || 'Penjaga Kos'
                    : adminTeam?.name || APPWRITE_CONFIG.adminTeamId}
                </span>
              </div>
              <div className="mt-1.5 truncate text-xs font-medium text-foreground">
                {user?.name || (capabilities.isStaff ? 'Penjaga Kos' : 'Admin')}
              </div>
              <div className="truncate font-mono text-xs text-muted-foreground">
                {user?.email}
              </div>
            </div>
          </div>
          <AdminUserIdBadgeDialog />
          <AccountSettingsDialog />
          <Button
            variant="outline"
            size="sm"
            className="mt-3 w-full"
            onClick={handleLogout}
            disabled={signingOut}
          >
            <LogOut className="size-3.5" />
            {signingOut ? 'Signing out...' : 'Sign out'}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-border bg-card lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="kos-overlay-anim fixed inset-0 bg-overlay backdrop-blur-xs"
            data-state="open"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="kos-drawer-enter fixed inset-y-0 left-0 z-50 w-64 border-r border-border bg-card shadow-xl">
            <div className="absolute right-3 top-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
              >
                <X className="size-4" />
              </Button>
            </div>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="size-5" />
            </Button>
            <div className="flex items-center gap-2 text-sm">
              <span className="font-serif text-base font-medium text-foreground lg:hidden">
                Kosan Desk
              </span>
              <Badge variant="neutral" font="mono" className="hidden sm:inline-flex">
                db:{APPWRITE_CONFIG.databaseId}
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Team <span className="font-mono text-foreground">{APPWRITE_CONFIG.adminTeamId}</span>
            </span>
          </div>
        </header>

        <main key={pathname} className="kos-page-enter mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-10">{children}</main>
      </div>
    </div>
  );
}
