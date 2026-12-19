import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Menu, X, type LucideIcon } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface NavItemConfig {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

interface AppSidebarShellProps {
  brandSlot: ReactNode;
  headerTitle: string;
  headerActionsSlot?: ReactNode;
  navAriaLabel: string;
  navItems: readonly NavItemConfig[];
  footerSlot?: ReactNode;
  sidebarWidthClass?: string;
}

export function AppSidebarShell({
  brandSlot,
  headerTitle,
  headerActionsSlot,
  navAriaLabel,
  navItems,
  footerSlot,
  sidebarWidthClass = 'w-64',
}: AppSidebarShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const wasMobileOpenRef = useRef(false);

  useEffect(() => {
    if (mobileNavOpen) {
      wasMobileOpenRef.current = true;
      mobileCloseRef.current?.focus();
    } else if (wasMobileOpenRef.current) {
      wasMobileOpenRef.current = false;
      mobileTriggerRef.current?.focus();
    }
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!mobileNavOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen]);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {mobileNavOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-20 bg-background/80 backdrop-blur-sm md:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside
        id="workspace-sidebar-nav"
        aria-label={navAriaLabel}
        className={cn(
          'fixed inset-y-0 left-0 z-30 flex w-[82vw] max-w-64 shrink-0 flex-col overflow-y-auto border-r bg-card transition-transform md:static md:visible md:w-64 md:translate-x-0',
          sidebarWidthClass,
          mobileNavOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          {brandSlot}
          <Button
            ref={mobileCloseRef}
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive
                    ? 'bg-accent font-semibold text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {footerSlot && <div className="shrink-0 border-t p-3.5">{footerSlot}</div>}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-2 border-b bg-card/90 px-3 backdrop-blur-sm sm:h-16 sm:px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              ref={mobileTriggerRef}
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0 md:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-expanded={mobileNavOpen}
              aria-controls="workspace-sidebar-nav"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </Button>
            <span className="truncate text-sm font-semibold text-muted-foreground">
              {headerTitle}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {headerActionsSlot}
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden p-3.5 sm:p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
