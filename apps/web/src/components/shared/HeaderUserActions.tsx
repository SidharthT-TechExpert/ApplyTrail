import { LogOut } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth, useLogout } from '@/hooks/use-auth';
import { getUserDisplayName, getUserInitials } from '@/lib/utils';

export function HeaderUserActions() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const logoutMutation = useLogout();

  if (!user) {
    return null;
  }

  const displayName = getUserDisplayName(user.fullName, user.email);
  const initials = getUserInitials(user.fullName, user.email);

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
      navigate('/login', { replace: true });
    } catch {
      // Logout failure does not crash header actions; session remains active.
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Link
        to="/settings"
        title={`${displayName} (${user.email})`}
        aria-label={`Profile settings for ${displayName}`}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary transition-colors hover:bg-primary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {initials}
      </Link>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={logoutMutation.isPending}
        onClick={() => void handleLogout()}
        aria-label="Sign out"
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Sign out</span>
      </Button>
    </div>
  );
}
