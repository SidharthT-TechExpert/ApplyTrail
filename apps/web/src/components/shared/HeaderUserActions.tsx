import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth, useLogout } from '@/hooks/use-auth';

export function HeaderUserActions() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const logoutMutation = useLogout();

  if (!user) {
    return null;
  }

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
      <span className="hidden max-w-[180px] truncate text-xs text-muted-foreground sm:inline">
        {user.email}
      </span>
      <Badge variant="outline" className="hidden sm:inline-flex">
        {user.role}
      </Badge>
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
