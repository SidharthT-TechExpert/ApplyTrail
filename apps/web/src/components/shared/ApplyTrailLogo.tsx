import { useId } from 'react';
import { cn } from '@/lib/utils';

interface ApplyTrailLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

export function ApplyTrailLogo({
  className,
  size = 'md',
  showWordmark = true,
}: ApplyTrailLogoProps) {
  const gradId = useId();
  const iconSize = size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-9 w-9' : 'h-7 w-7';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <span className={cn('inline-flex items-center gap-2 select-none', className)}>
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconSize, 'shrink-0')}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="32" x2="32" y2="4" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6D28D9" />
            <stop offset="100%" stopColor="#4F46E5" />
          </linearGradient>
        </defs>
        <path d="M6.5 29.5L15.2 6.5H20.4L11.7 29.5H6.5Z" fill={`url(#${gradId})`} />
        <path d="M17.2 14.5L23.1 29.5H28.8L20.4 7.8L17.2 14.5Z" fill="#7C3AED" fillOpacity="0.88" />
        <path d="M13 21.5H22.2L20.8 25.2H11.6L13 21.5Z" fill="#4F46E5" />
      </svg>
      {showWordmark && (
        <span className={cn('font-bold tracking-tight text-foreground', textSize)}>ApplyTrail</span>
      )}
    </span>
  );
}
