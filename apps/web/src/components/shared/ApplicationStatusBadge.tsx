import type { ApplicationStatusSummary } from '@jobtrack/shared';

interface ApplicationStatusBadgeProps {
  status: Pick<ApplicationStatusSummary, 'name' | 'color'>;
}

function hexToTintStyle(color: string): { backgroundColor?: string; borderColor?: string } {
  if (/^#[0-9a-fA-F]{6}$/.test(color)) {
    return {
      backgroundColor: `${color}1A`,
      borderColor: `${color}40`,
    };
  }
  return {};
}

export function ApplicationStatusBadge({ status }: ApplicationStatusBadgeProps) {
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground"
      style={hexToTintStyle(status.color)}
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: status.color }}
        aria-hidden="true"
      />
      <span>{status.name}</span>
    </span>
  );
}
