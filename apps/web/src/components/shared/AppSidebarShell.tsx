import { useEffect, useState, type ReactNode } from 'react';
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
  sidebarWidthClass = 'w-60',
}: AppSidebarShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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
        aria-label={navAriaLabel}
        className={cn(
          'fixed inset-y-0 left-0 z-30 flex shrink-0 flex-col overflow-y-auto border-r bg-card transition-transform md:static md:visible md:translate-x-0',
          sidebarWidthClass,
          mobileNavOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
          {brandSlot}
          <Button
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

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {footerSlot && <div className="shrink-0 border-t p-3">{footerSlot}</div>}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b bg-card px-4 md:px-6">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-expanded={mobileNavOpen}
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </Button>
            <h1 className="text-sm font-semibold">{headerTitle}</h1>
          </div>
          <div className="flex items-center gap-2">
            {headerActionsSlot}
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
