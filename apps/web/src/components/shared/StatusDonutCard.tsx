import type { DistributionItem } from '@jobtrack/shared';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const FALLBACK_COLORS = ['#6366f1', '#f59e0b', '#8b5cf6', '#10b981', '#ef4444', '#64748b'];

interface StatusDonutCardProps {
  title?: string;
  totalApplications: number;
  items: DistributionItem[];
}

export function StatusDonutCard({
  title = 'Application Status Overview',
  totalApplications,
  items,
}: StatusDonutCardProps) {
  const nonZero = items.filter((item) => item.count > 0);
  const sumCounts = nonZero.reduce((acc, item) => acc + item.count, 0);
  const denominator = sumCounts > 0 ? sumCounts : Math.max(totalApplications, 1);

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {nonZero.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed text-center">
            <p className="text-sm font-medium text-foreground">No application statuses yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Add your first application to visualize pipeline distribution.
            </p>
          </div>
        ) : (
          <div className="grid items-center gap-5 sm:grid-cols-[190px_1fr]">
            <div className="relative mx-auto h-[180px] w-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={nonZero}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={54}
                    outerRadius={78}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {nonZero.map((entry, idx) => (
                      <Cell
                        key={entry.key}
                        fill={entry.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      `${String(value ?? 0)} apps`,
                      String(name ?? ''),
                    ]}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      color: 'hsl(var(--card-foreground))',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                    itemStyle={{ color: 'hsl(var(--card-foreground))' }}
                    labelStyle={{ color: 'hsl(var(--card-foreground))', fontWeight: 600 }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold tabular-nums tracking-tight">
                  {totalApplications}
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">
                  {totalApplications === 1 ? 'Application' : 'Applications'}
                </span>
              </div>
            </div>

            <ul className="space-y-2.5 text-sm">
              {nonZero.map((item, idx) => {
                const pct = ((item.count / denominator) * 100).toFixed(1);
                const dotColor = item.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
                return (
                  <li key={item.key} className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-foreground">{item.label}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-xs">
                      <span className="font-semibold text-foreground">{item.count}</span>{' '}
                      <span className="text-muted-foreground">({pct}%)</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
