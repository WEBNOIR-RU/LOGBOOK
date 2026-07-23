import {
  ArcElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from "chart.js";
import { Doughnut, Line } from "react-chartjs-2";
import { useId, useMemo } from "react";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend,
);

const FONT = { family: "Cousine, ui-monospace, monospace", size: 11 };

function hexAlpha(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = Number.parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

export function AreaChart({
  values,
  labels,
  label,
  unit = "",
  color = "#0f172a",
  height = 140,
}: {
  values: number[];
  labels?: string[];
  label: string;
  unit?: string;
  color?: string;
  height?: number;
}) {
  const latest = values.length ? values[values.length - 1] : 0;
  const xLabels = labels ?? values.map((_, i) => String(i + 1));

  const data: ChartData<"line"> = useMemo(
    () => ({
      labels: xLabels,
      datasets: [
        {
          label,
          data: values,
          borderColor: color,
          backgroundColor: hexAlpha(color, 0.14),
          fill: true,
          tension: 0.35,
          pointRadius: values.length > 24 ? 0 : 2.5,
          pointHoverRadius: 5,
          pointBackgroundColor: color,
          borderWidth: 2.25,
        },
      ],
    }),
    [xLabels, values, label, color],
  );

  const options: ChartOptions<"line"> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "rgba(15,23,42,0.92)",
          titleFont: FONT,
          bodyFont: FONT,
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctx: { parsed: { y: number | null } }) =>
              `${ctx.parsed.y?.toFixed(1) ?? "—"}${unit ? ` ${unit}` : ""}`,
          },
        },
      },
      scales: {
        x: {
          display: false,
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          ticks: {
            font: FONT,
            color: "#5d5f5d",
            maxTicksLimit: 4,
            callback: (v: string | number) => `${v}${unit === "%" ? "%" : ""}`,
          },
          grid: {
            color: "rgba(0,0,0,0.05)",
          },
        },
      },
      animation: { duration: 450 },
    }),
    [unit],
  );

  return (
    <div className="chart-card">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <h3 className="text-xs font-bold m-0 uppercase tracking-wide text-secondary">
          {label}
        </h3>
        <span className="text-lg font-bold tabular-nums">
          {typeof latest === "number" ? latest.toFixed(1) : "—"}
          <span className="text-xs text-secondary font-normal ml-1">{unit}</span>
        </span>
      </div>
      {values.length < 2 ? (
        <p className="text-xs text-secondary m-0 py-6">Копится история…</p>
      ) : (
        <div style={{ height }}>
          <Line data={data} options={options} />
        </div>
      )}
    </div>
  );
}

export function SmoothBarChart({
  points,
  label,
  color = "#0f172a",
}: {
  points: { date: string; count: number }[];
  label: string;
  color?: string;
}) {
  const data: ChartData<"line"> = useMemo(
    () => ({
      labels: points.map((p) => p.date.slice(5)),
      datasets: [
        {
          label,
          data: points.map((p) => p.count),
          borderColor: color,
          backgroundColor: hexAlpha(color, 0.12),
          fill: true,
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 4,
          borderWidth: 2.25,
        },
      ],
    }),
    [points, label, color],
  );

  const options: ChartOptions<"line"> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "rgba(15,23,42,0.92)",
          titleFont: FONT,
          bodyFont: FONT,
          padding: 10,
          cornerRadius: 8,
        },
      },
      scales: {
        x: {
          ticks: { font: { ...FONT, size: 10 }, color: "#5d5f5d", maxTicksLimit: 6 },
          grid: { display: false },
          border: { display: false },
        },
        y: {
          beginAtZero: true,
          ticks: { font: FONT, color: "#5d5f5d", maxTicksLimit: 4 },
          grid: { color: "rgba(0,0,0,0.05)" },
          border: { display: false },
        },
      },
      animation: { duration: 450 },
    }),
    [],
  );

  return (
    <div className="chart-card">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <h3 className="text-xs font-bold m-0 uppercase tracking-wide text-secondary">
          {label}
        </h3>
        <span className="text-sm font-bold tabular-nums">
          max {points.length ? Math.max(...points.map((p) => p.count), 0) : 0}
        </span>
      </div>
      {points.length < 2 ? (
        <p className="text-xs text-secondary m-0 py-4">Нет данных</p>
      ) : (
        <div style={{ height: 120 }}>
          <Line data={data} options={options} />
        </div>
      )}
    </div>
  );
}

export function Gauge({
  value,
  label,
  unit = "%",
  max = 100,
  hint,
  goodWhenHigh = false,
}: {
  value: number;
  label: string;
  unit?: string;
  max?: number;
  hint?: string;
  /** When true, high values are healthy (e.g. cache hit). */
  goodWhenHigh?: boolean;
}) {
  const uid = useId();
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const tone = goodWhenHigh
    ? pct >= 90
      ? "#10b981"
      : pct >= 70
        ? "#ca8a04"
        : "#ba1a1a"
    : pct >= 85
      ? "#ba1a1a"
      : pct >= 65
        ? "#ca8a04"
        : "#10b981";

  const data: ChartData<"doughnut"> = useMemo(
    () => ({
      labels: [label, "rest"],
      datasets: [
        {
          data: [pct, Math.max(0, 100 - pct)],
          backgroundColor: [tone, "rgba(0,0,0,0.06)"],
          borderWidth: 0,
          hoverOffset: 0,
        },
      ],
    }),
    [pct, label, tone],
  );

  const options: ChartOptions<"doughnut"> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: "78%",
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false },
      },
      animation: { duration: 500 },
    }),
    [],
  );

  return (
    <div className="gauge-card" title={hint}>
      <div className="relative mx-auto" style={{ width: 88, height: 88 }}>
        <Doughnut key={uid} data={data} options={options} />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-sm font-bold tabular-nums">
            {value.toFixed(0)}
            {unit}
          </span>
        </div>
      </div>
      <div className="text-xs text-center text-secondary mt-1">{label}</div>
      {hint ? (
        <div className="text-[10px] text-center text-secondary mt-0.5 leading-snug opacity-80">
          {hint}
        </div>
      ) : null}
    </div>
  );
}
