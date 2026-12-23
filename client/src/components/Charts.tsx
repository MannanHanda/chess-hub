import type { HourRow, RatingProgress, TimeUse } from "@chess-hub/shared";
import { SMALL_SAMPLE } from "@chess-hub/shared";
import type { ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate, plural } from "../format.ts";
import { percent } from "./Score.tsx";

const axis = { stroke: "var(--ink-soft)", fontSize: 12, tickLine: false, axisLine: false } as const;
const grid = <CartesianGrid vertical={false} stroke="var(--line)" />;
const dot = { r: 5, fill: "var(--chart-main)", stroke: "var(--panel)", strokeWidth: 2 };
const monthYear = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });

const tip = (title: ReactNode, detail: ReactNode) => <div className="chart-tip"><strong>{title}</strong><span>{detail}</span></div>;

/** One rating over time. There is no way to pass it two, because the sites' scales differ. */
export function RatingChart({ rating }: { rating: RatingProgress }) {
  const { peak, points } = rating;
  const [from, to] = [points[0]!.at, points.at(-1)!.at];
  const along = (peak.at - from) / (to - from || 1); // near an edge, the label moves to the side with room
  // The chart keeps each day's last rating, so the peak sits at its own height on that day.
  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={points} margin={{ top: 24, right: 12, bottom: 0, left: -8 }} accessibilityLayer>
        <defs>
          <linearGradient id="rating-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--chart-main)" stopOpacity={0.24} /><stop offset="1" stopColor="var(--chart-main)" stopOpacity={0} />
          </linearGradient>
        </defs>
        {grid}
        <XAxis {...axis} dataKey="at" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(at) => monthYear.format(at)} minTickGap={56} />
        <YAxis {...axis} domain={["auto", "auto"]} allowDecimals={false} width={56} />
        <Tooltip isAnimationActive={false} cursor={{ stroke: "var(--line-strong)" }}
          content={({ active, payload }) => (active && payload?.[0] ? tip(payload[0].payload.rating, formatDate(payload[0].payload.at)) : null)} />
        <Area dataKey="rating" stroke="var(--chart-main)" strokeWidth={2} fill="url(#rating-fill)" activeDot={dot} isAnimationActive={false} />
        <ReferenceDot x={peak.at} y={peak.rating} {...dot} ifOverflow="extendDomain"
          label={{ value: `Peak ${peak.rating}`, position: along > 0.9 ? "left" : along < 0.1 ? "right" : "top", offset: 10, fill: "var(--ink)", fontSize: 12, fontWeight: 600 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function MoveTimeChart({ use }: { use: TimeUse }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={use.byMove.filter((move) => move.games >= SMALL_SAMPLE || use.games < SMALL_SAMPLE)} margin={{ top: 8, right: 12, bottom: 0, left: -16 }} accessibilityLayer>
        {grid}
        <XAxis {...axis} dataKey="move" minTickGap={24} />
        <YAxis {...axis} unit="s" />
        <Tooltip isAnimationActive={false} cursor={{ stroke: "var(--line-strong)" }}
          content={({ active, payload }) => (active && payload?.[0]
            ? tip(`${Number(payload[0].payload.seconds).toFixed(1)} seconds`, `Move ${payload[0].payload.move}, ${plural(payload[0].payload.games, "game")}`) : null)} />
        <Area dataKey="seconds" stroke="var(--chart-main)" strokeWidth={2} fill="var(--chart-main)" fillOpacity={0.12} activeDot={dot} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Bars start from 50%, an even score, so good and bad hours point in different directions. */
export function HourChart({ rows, onPick }: { rows: HourRow[]; onPick?: (hour: number) => void }) {
  const hours = rows.map((row) => ({ ...row, gap: row.score === null ? null : row.score * 100 - 50 }));
  const reach = Math.min(50, Math.max(10, ...hours.map(({ gap }) => Math.ceil(Math.abs(gap ?? 0) / 10) * 10)));
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={hours} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} accessibilityLayer>
        {grid}
        <XAxis {...axis} dataKey="hour" tickFormatter={(hour) => `${hour}:00`} minTickGap={16} />
        <YAxis {...axis} domain={[-reach, reach]} ticks={[-reach, -reach / 2, 0, reach / 2, reach]} tickFormatter={(gap) => `${50 + Number(gap)}%`} />
        <Tooltip isAnimationActive={false} cursor={{ fill: "var(--hover)" }}
          content={({ active, payload }) => {
            const row = payload?.[0]?.payload as HourRow | undefined;
            return active && row && row.score !== null
              ? tip(percent(row.score), `${row.hour}:00 to ${row.hour}:59, ${plural(row.games, "game")}${row.games < SMALL_SAMPLE ? ", small sample" : ""}`) : null;
          }} />
        <ReferenceLine y={0} stroke="var(--ink-soft)" />
        <Bar dataKey="gap" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false}
          {...(onPick && { cursor: "pointer", onClick: (_bar: unknown, index: number) => onPick(hours[index]!.hour) })}>
          {hours.map((row) => (
            <Cell key={row.hour} fill={(row.gap ?? 0) < 0 ? "var(--chart-against)" : "var(--chart-main)"} fillOpacity={row.games < SMALL_SAMPLE ? 0.35 : 1} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
