import type { TrendPoint } from '@jobtrack/shared';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const TOOLTIP_CONTENT_STYLE = {
  backgroundColor: 'hsl(var(--card))',
  borderColor: 'hsl(var(--border))',
  color: 'hsl(var(--card-foreground))',
  borderRadius: '0.375rem',
  fontSize: '12px',
};

const TOOLTIP_ITEM_STYLE = {
  color: 'hsl(var(--card-foreground))',
};

const TOOLTIP_LABEL_STYLE = {
  color: 'hsl(var(--card-foreground))',
  fontWeight: 600,
};

const AXIS_TICK_STYLE = {
  fill: 'hsl(var(--muted-foreground))',
  fontSize: 11,
};

const AXIS_LINE_STYLE = {
  stroke: 'hsl(var(--border))',
};

export function TrendAreaChart({ data, height = 240 }: { data: TrendPoint[]; height?: number }) {
  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-xs text-muted-foreground">
        No application trend data for the selected range.
      </p>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK_STYLE}
            axisLine={AXIS_LINE_STYLE}
            tickLine={AXIS_LINE_STYLE}
          />
          <YAxis
            allowDecimals={false}
            tick={AXIS_TICK_STYLE}
            axisLine={AXIS_LINE_STYLE}
            tickLine={AXIS_LINE_STYLE}
          />
          <Tooltip
            contentStyle={TOOLTIP_CONTENT_STYLE}
            itemStyle={TOOLTIP_ITEM_STYLE}
            labelStyle={TOOLTIP_LABEL_STYLE}
          />
          <Legend wrapperStyle={{ fontSize: '11px' }} />
          <Area
            type="monotone"
            dataKey="applications"
            name="Applied"
            stroke="#2563eb"
            fill="#2563eb"
            fillOpacity={0.2}
          />
          <Area
            type="monotone"
            dataKey="interviews"
            name="Interviews"
            stroke="#0d9488"
            fill="#0d9488"
            fillOpacity={0.2}
          />
          <Area
            type="monotone"
            dataKey="offers"
            name="Offers"
            stroke="#16a34a"
            fill="#16a34a"
            fillOpacity={0.2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface SimpleBarDatum {
  label: string;
  value: number;
}

export function SimpleBarChart({
  data,
  valueLabel = 'Count',
  barColor = '#2563eb',
  height = 240,
  allowDecimals = false,
}: {
  data: SimpleBarDatum[];
  valueLabel?: string;
  barColor?: string;
  height?: number;
  allowDecimals?: boolean;
}) {
  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-xs text-muted-foreground">
        No records available for the selected range.
      </p>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK_STYLE}
            axisLine={AXIS_LINE_STYLE}
            tickLine={AXIS_LINE_STYLE}
          />
          <YAxis
            allowDecimals={allowDecimals}
            tick={AXIS_TICK_STYLE}
            axisLine={AXIS_LINE_STYLE}
            tickLine={AXIS_LINE_STYLE}
          />
          <Tooltip
            contentStyle={TOOLTIP_CONTENT_STYLE}
            itemStyle={TOOLTIP_ITEM_STYLE}
            labelStyle={TOOLTIP_LABEL_STYLE}
            cursor={{ fill: 'hsl(var(--muted) / 0.5)' }}
          />
          <Bar dataKey="value" name={valueLabel} fill={barColor} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
