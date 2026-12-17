import { cn } from '@/lib/utils';

interface CompanyAvatarProps {
  name: string;
  className?: string;
}

export function CompanyAvatar({ name, className }: CompanyAvatarProps) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-muted text-xs font-semibold text-foreground',
        className,
      )}
    >
      {initials || '?'}
    </div>
  );
}
