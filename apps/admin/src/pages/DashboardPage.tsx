import { useCallback, useEffect, useState } from "react";
import { AreaChart, Gauge, SmoothBarChart } from "../components/Charts";
import { api, type Analytics, type SystemDashboard } from "../lib/api";

function StatusDot({ status }: { status: string }) {
  const color =
    status === "up" ? "var(--color-accent-emerald)" : "var(--color-error)";
  return (
    <span
      className="inline-block w-2 h-2 rounded-full shrink-0"
      style={{ background: color }}
      aria-hidden
    />
  );
}

function formatRub(n: number): string {
  return new Intl.NumberFormat("ru-RU").format(n) + " ₽";
}

export function DashboardPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [system, setSystem] = useState<SystemDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [analytics, sys] = await Promise.all([
        api<Analytics>("/analytics/overview?days=30"),
        api<SystemDashboard>("/system/dashboard"),
      ]);
      setData(analytics);
      setSystem(sys);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(id);
  }, [load]);

  if (loading && !data) return <p className="text-secondary">Загрузка…</p>;
  if (error && !data) return <p className="text-error">{error}</p>;
  if (!data || !system) return null;

  const o = data.overview;
  const b = system.broker;
  const h = system.host;
  const d = system.database;
  const hist = system.history ?? [];
  const histLabels = hist.map((p) =>
    new Date(p.ts).toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
  );

  const kpis = [
    { label: "Пользователи", value: o.users_total, hint: `${o.users_active} активных` },
    { label: "Документы", value: o.documents_total, hint: "загрузки" },
    { label: "Транскрибации", value: o.transcriptions_total, hint: "ASR" },
    { label: "Компании", value: o.companies_total, hint: `${o.folders_total} папок` },
    {
      label: "Outbox",
      value: system.outbox.pending,
      hint: `${system.outbox.failed} failed`,
    },
    {
      label: "RMQ ready",
      value: b.messages_ready,
      hint: `${b.messages_unacked} unacked`,
    },
  ];

  const servicesSorted = [...system.services].sort((a, c) =>
    a.name.localeCompare(c.name),
  );

  return (
    <div className="space-y-7 dash-page">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Обзор</h1>
          <p className="page-sub">
            Метрики, ресурсы и статусы · обновление каждые 10с
          </p>
        </div>
        <div className="pill-stat">
          <StatusDot status={system.healthy_count === system.total_count ? "up" : "down"} />
          <span className="tabular-nums font-bold">{system.healthy_count}</span>
          <span className="text-secondary">/ {system.total_count} up</span>
        </div>
      </header>

      {error ? <p className="text-error text-sm m-0">{error}</p> : null}

      <section className="gauge-row">
        <Gauge value={h.cpu_percent} label="CPU" hint="Загрузка процессора" />
        <Gauge value={h.ram_percent} label="RAM" hint="Использование ОЗУ" />
        <Gauge value={b.mem_percent || 0} label="RabbitMQ RAM" hint="Память брокера" />
        <Gauge
          value={d.cache_hit_ratio ?? 0}
          label="DB cache hit"
          unit="%"
          goodWhenHigh
          hint="Доля чтений из RAM — 100% это хорошо"
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <AreaChart
          values={hist.map((p) => p.cpu_percent)}
          labels={histLabels}
          label="CPU"
          unit="%"
          color="#0f172a"
        />
        <AreaChart
          values={hist.map((p) => p.ram_percent)}
          labels={histLabels}
          label="ОЗУ"
          unit="%"
          color="#0369a1"
        />
        <AreaChart
          values={hist.map((p) => p.db_connections)}
          labels={histLabels}
          label="БД connections"
          color="#047857"
        />
        <AreaChart
          values={hist.map((p) => p.db_size_mb)}
          labels={histLabels}
          label="БД размер"
          unit="MB"
          color="#0f766e"
        />
        <AreaChart
          values={hist.map((p) => p.rmq_mem_percent)}
          labels={histLabels}
          label="RabbitMQ RAM"
          unit="%"
          color="#a16207"
        />
        <AreaChart
          values={hist.map((p) => p.rmq_messages)}
          labels={histLabels}
          label="RabbitMQ msgs"
          color="#92400e"
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
        <div className="soft-panel">
          <div className="text-xs text-secondary mb-1">Host RAM</div>
          <div className="font-bold tabular-nums">
            {h.ram_used_mb.toFixed(0)} / {h.ram_total_mb.toFixed(0)} MB
          </div>
        </div>
        <div className="soft-panel">
          <div className="text-xs text-secondary mb-1">Postgres</div>
          <div className="font-bold tabular-nums">
            {d.size_mb.toFixed(1)} MB · {d.connections} conn · {d.active_queries} active
          </div>
        </div>
        <div className="soft-panel">
          <div className="text-xs text-secondary mb-1">RabbitMQ mem</div>
          <div className="font-bold tabular-nums">
            {b.mem_used_mb.toFixed(0)} / {b.mem_limit_mb.toFixed(0)} MB · proc{" "}
            {b.proc_used}/{b.proc_total}
          </div>
        </div>
      </section>

      <section className="kpi-grid">
        {kpis.map((k) => (
          <div key={k.label} className="kpi-cell">
            <div className="text-xs text-secondary">{k.label}</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">{k.value}</div>
            <div className="text-[11px] text-secondary mt-1">{k.hint}</div>
          </div>
        ))}
      </section>

      <section>
        <h2 className="section-title">Статусы сервисов</h2>
        <div className="service-grid">
          {servicesSorted.map((s) => (
            <div key={s.name} className="service-tile">
              <div className="flex items-center gap-2">
                <StatusDot status={s.status} />
                <span className="font-bold text-sm">{s.name}</span>
              </div>
              <div className="text-[11px] text-secondary mt-1 uppercase tracking-wide">
                {s.kind}
                {s.latency_ms != null ? ` · ${s.latency_ms}ms` : ""}
              </div>
              {s.detail ? (
                <div className="text-[11px] text-secondary mt-1 truncate" title={s.detail}>
                  {s.detail}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="soft-panel space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="section-title m-0">RabbitMQ</h2>
            <span className="flex items-center gap-2 text-xs">
              <StatusDot status={b.status} />
              {b.status}
              {b.rabbitmq_version ? ` · v${b.rabbitmq_version}` : ""}
            </span>
          </div>
          {b.status === "down" ? (
            <p className="text-sm text-error m-0">{b.detail || "Management API недоступен"}</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-lg font-bold tabular-nums">
                    {b.publish_rate.toFixed(1)}
                  </div>
                  <div className="text-[10px] text-secondary">publish/s</div>
                </div>
                <div>
                  <div className="text-lg font-bold tabular-nums">
                    {b.deliver_rate.toFixed(1)}
                  </div>
                  <div className="text-[10px] text-secondary">deliver/s</div>
                </div>
                <div>
                  <div className="text-lg font-bold tabular-nums">{b.ack_rate.toFixed(1)}</div>
                  <div className="text-[10px] text-secondary">ack/s</div>
                </div>
              </div>
              <AreaChart
                values={hist.map((p) => p.rmq_publish_rate)}
                labels={histLabels}
                label="Publish rate"
                unit="/s"
                color="#a16207"
                height={90}
              />
              <div className="overflow-auto max-h-52 rounded-lg">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Очередь</th>
                      <th>Ready</th>
                      <th>Unack</th>
                      <th>Cons</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.queues_detail.map((q) => (
                      <tr key={`${q.vhost}/${q.name}`}>
                        <td className="text-xs font-mono">{q.name || "—"}</td>
                        <td className="tabular-nums text-xs">{q.messages_ready}</td>
                        <td className="tabular-nums text-xs">{q.messages_unacked}</td>
                        <td className="tabular-nums text-xs">{q.consumers}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[10px] text-secondary m-0 leading-relaxed">
                Ready — сообщения ждут потребителя · Unack — взяты в работу, ещё не
                подтверждены · Cons — число подключённых consumers
              </p>
            </>
          )}
        </div>

        <div className="soft-panel space-y-4">
          <h2 className="section-title m-0">Outbox</h2>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-lg font-bold tabular-nums">{system.outbox.pending}</div>
              <div className="text-[10px] text-secondary">pending</div>
            </div>
            <div>
              <div className="text-lg font-bold tabular-nums">{system.outbox.published}</div>
              <div className="text-[10px] text-secondary">published</div>
            </div>
            <div>
              <div className="text-lg font-bold tabular-nums text-error">
                {system.outbox.failed}
              </div>
              <div className="text-[10px] text-secondary">failed</div>
            </div>
          </div>
          <SmoothBarChart points={data.registrations} label="Регистрации 30д" />
          <SmoothBarChart
            points={data.document_uploads}
            label="Документы 30д"
            color="#0369a1"
          />
        </div>
      </section>

      <section className="soft-panel overflow-auto space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="section-title m-0">Тарифы</h2>
          <div className="text-sm">
            <span className="text-secondary text-xs mr-2">Доход / мес (без owner)</span>
            <span className="font-bold tabular-nums text-lg">
              {formatRub(data.revenue_rub_month ?? 0)}
            </span>
          </div>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>План</th>
              <th>Slug</th>
              <th>Цена / мес</th>
              <th>Пользователи</th>
              <th>Доход</th>
            </tr>
          </thead>
          <tbody>
            {data.plans.map((p) => (
              <tr key={p.plan_id}>
                <td>{p.title}</td>
                <td className="text-secondary">{p.slug}</td>
                <td className="tabular-nums">
                  {p.slug === "owner" ? "—" : formatRub(p.price_rub_month)}
                </td>
                <td className="tabular-nums">{p.users}</td>
                <td className="tabular-nums">
                  {p.slug === "owner" ? (
                    <span className="text-secondary text-xs">не учитывается</span>
                  ) : (
                    formatRub(p.revenue_rub_month)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[10px] text-secondary m-0">
          Доход = цена × число пользователей. Тариф owner (внутренний) в сумму не входит.
        </p>
      </section>
    </div>
  );
}
