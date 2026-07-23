import { useEffect, useMemo, useRef, useState } from "react";
import { api, type SchemaGraph, type TableRows } from "../lib/api";

type Pan = { x: number; y: number };
type NodePos = { x: number; y: number; w: number; h: number };

function layoutTree(
  schema: SchemaGraph,
  focus: string | null,
): Map<string, NodePos> {
  const incoming = new Map<string, Set<string>>();
  const outgoing = new Map<string, Set<string>>();
  for (const t of schema.tables) {
    incoming.set(t.name, new Set());
    outgoing.set(t.name, new Set());
  }
  for (const fk of schema.foreign_keys) {
    incoming.get(fk.from_table)?.add(fk.to_table);
    outgoing.get(fk.to_table)?.add(fk.from_table);
  }

  let names = schema.tables.map((t) => t.name);
  if (focus) {
    const keep = new Set<string>([focus]);
    for (const fk of schema.foreign_keys) {
      if (fk.from_table === focus || fk.to_table === focus) {
        keep.add(fk.from_table);
        keep.add(fk.to_table);
      }
    }
    // 2-hop
    for (const fk of schema.foreign_keys) {
      if (keep.has(fk.from_table) || keep.has(fk.to_table)) {
        keep.add(fk.from_table);
        keep.add(fk.to_table);
      }
    }
    names = names.filter((n) => keep.has(n));
  }

  const depth = new Map<string, number>();
  const roots = names.filter((n) => (incoming.get(n)?.size ?? 0) === 0);
  const queue = [...(roots.length ? roots : names.slice(0, 1))];
  for (const r of queue) depth.set(r, 0);
  while (queue.length) {
    const cur = queue.shift()!;
    const d = depth.get(cur) ?? 0;
    for (const child of outgoing.get(cur) ?? []) {
      if (!names.includes(child)) continue;
      if (!depth.has(child) || (depth.get(child) ?? 0) < d + 1) {
        depth.set(child, d + 1);
        queue.push(child);
      }
    }
  }
  for (const n of names) {
    if (!depth.has(n)) depth.set(n, 0);
  }

  const layers = new Map<number, string[]>();
  for (const n of names) {
    const d = depth.get(n) ?? 0;
    if (!layers.has(d)) layers.set(d, []);
    layers.get(d)!.push(n);
  }
  for (const list of layers.values()) list.sort();

  const meta = new Map(schema.tables.map((t) => [t.name, t]));
  const map = new Map<string, NodePos>();
  const colGap = 260;
  const rowGap = 28;
  for (const [layer, list] of [...layers.entries()].sort((a, b) => a[0] - b[0])) {
    let y = 24;
    for (const name of list) {
      const cols = meta.get(name)?.columns.length ?? 0;
      const h = 40 + Math.min(cols, 7) * 15 + 10;
      map.set(name, { x: 32 + layer * colGap, y, w: 210, h });
      y += h + rowGap;
    }
  }
  return map;
}

export function DatabasePage() {
  const [schema, setSchema] = useState<SchemaGraph | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [rows, setRows] = useState<TableRows | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [scale, setScale] = useState(0.85);
  const [pan, setPan] = useState<Pan>({ x: 24, y: 24 });
  const [query, setQuery] = useState("");
  const [focusMode, setFocusMode] = useState(true);
  const [insertOpen, setInsertOpen] = useState(false);
  const [insertValues, setInsertValues] = useState<Record<string, string>>({});
  const [panelFullscreen, setPanelFullscreen] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef({ pan: { x: 24, y: 24 }, scale: 0.85 });
  const drag = useRef<{
    pointerId: number;
    ox: number;
    oy: number;
    px: number;
    py: number;
    moved: boolean;
    nodeName: string | null;
  } | null>(null);
  const [editCell, setEditCell] = useState<{
    pk: Record<string, unknown>;
    column: string;
    value: string;
  } | null>(null);
  const [editRow, setEditRow] = useState<{
    pk: Record<string, unknown>;
    values: Record<string, string>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api<SchemaGraph>("/db/schema");
        if (!cancelled) setSchema(res);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Ошибка");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    viewRef.current = { pan, scale };
  }, [pan, scale]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { pan: p, scale: s } = viewRef.current;
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      const next = Math.min(2.5, Math.max(0.25, s * factor));
      if (next === s) return;
      const worldX = (mx - p.x) / s;
      const worldY = (my - p.y) / s;
      const nextPan = {
        x: mx - worldX * next,
        y: my - worldY * next,
      };
      viewRef.current = { pan: nextPan, scale: next };
      setScale(next);
      setPan(nextPan);
    };

    el.addEventListener("wheel", onWheel, { passive: false, capture: true });
    return () => el.removeEventListener("wheel", onWheel, { capture: true });
  }, []);

  useEffect(() => {
    if (!panelFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanelFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [panelFullscreen]);

  function startPan(
    clientX: number,
    clientY: number,
    pointerId: number,
    nodeName: string | null,
  ) {
    const { pan: p } = viewRef.current;
    drag.current = {
      pointerId,
      ox: clientX,
      oy: clientY,
      px: p.x,
      py: p.y,
      moved: false,
      nodeName,
    };
  }

  function movePan(clientX: number, clientY: number) {
    const d = drag.current;
    if (!d) return;
    const dx = clientX - d.ox;
    const dy = clientY - d.oy;
    if (!d.moved && dx * dx + dy * dy > 25) d.moved = true;
    if (!d.moved) return;
    const nextPan = { x: d.px + dx, y: d.py + dy };
    viewRef.current = { ...viewRef.current, pan: nextPan };
    setPan(nextPan);
  }

  function endPan() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved && d.nodeName) {
      setSelected(d.nodeName);
      setPage(1);
    }
  }

  useEffect(() => {
    if (!selected) {
      setRows(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await api<TableRows>(
          `/db/tables/${encodeURIComponent(selected)}/rows?page=${page}&page_size=25`,
        );
        if (!cancelled) setRows(res);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Ошибка");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selected, page]);

  const positions = useMemo(() => {
    if (!schema) return new Map<string, NodePos>();
    return layoutTree(schema, focusMode ? selected : null);
  }, [schema, selected, focusMode]);

  const selectedMeta = schema?.tables.find((t) => t.name === selected) ?? null;
  const related =
    schema && selected
      ? schema.foreign_keys.filter(
          (fk) => fk.from_table === selected || fk.to_table === selected,
        )
      : [];

  const filteredTables =
    schema?.tables.filter((t) =>
      t.name.toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? [];

  async function saveEdit() {
    if (!selected || !editCell) return;
    try {
      setError(null);
      await api(
        `/db/tables/${encodeURIComponent(selected)}/rows?pk=${encodeURIComponent(JSON.stringify(editCell.pk))}`,
        {
          method: "PATCH",
          body: JSON.stringify({ values: { [editCell.column]: editCell.value } }),
        },
      );
      setEditCell(null);
      const res = await api<TableRows>(
        `/db/tables/${encodeURIComponent(selected)}/rows?page=${page}&page_size=25`,
      );
      setRows(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка обновления");
    }
  }

  async function saveEditRow() {
    if (!selected || !editRow) return;
    const values: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(editRow.values)) {
      if (Object.prototype.hasOwnProperty.call(editRow.pk, k)) continue;
      values[k] = v === "" ? null : v;
    }
    try {
      setError(null);
      await api(
        `/db/tables/${encodeURIComponent(selected)}/rows?pk=${encodeURIComponent(JSON.stringify(editRow.pk))}`,
        {
          method: "PATCH",
          body: JSON.stringify({ values }),
        },
      );
      setEditRow(null);
      const res = await api<TableRows>(
        `/db/tables/${encodeURIComponent(selected)}/rows?page=${page}&page_size=25`,
      );
      setRows(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка обновления");
    }
  }

  function openEditRow(pk: Record<string, unknown>, row: Record<string, unknown>) {
    const values: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      values[k] = v == null ? "" : String(v);
    }
    setEditCell(null);
    setEditRow({ pk, values });
  }

  async function deleteRow(pk: Record<string, unknown>) {
    if (!selected) return;
    if (!confirm("Удалить строку?")) return;
    try {
      setError(null);
      await api(`/db/tables/${encodeURIComponent(selected)}/rows`, {
        method: "DELETE",
        body: JSON.stringify({ pk }),
      });
      const res = await api<TableRows>(
        `/db/tables/${encodeURIComponent(selected)}/rows?page=${page}&page_size=25`,
      );
      setRows(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка удаления");
    }
  }

  async function insertRow() {
    if (!selected) return;
    const values: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(insertValues)) {
      if (v === "") continue;
      values[k] = v;
    }
    try {
      await api(`/db/tables/${encodeURIComponent(selected)}/rows`, {
        method: "POST",
        body: JSON.stringify({ values }),
      });
      setInsertOpen(false);
      setInsertValues({});
      setPage(1);
      const res = await api<TableRows>(
        `/db/tables/${encodeURIComponent(selected)}/rows?page=1&page_size=25`,
      );
      setRows(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка вставки");
    }
  }

  function copySelect() {
    if (!selected) return;
    void navigator.clipboard.writeText(`SELECT * FROM "${selected}" LIMIT 100;`);
  }

  return (
    <div
      className={`db-workspace no-select ${panelFullscreen ? "panel-fs-active" : ""}`}
    >
      {panelFullscreen ? (
        <div
          className="db-panel-scrim"
          aria-hidden
          onClick={() => setPanelFullscreen(false)}
        />
      ) : null}

      <aside
        className={`db-side soft-panel ${panelFullscreen ? "is-fullscreen" : ""}`}
      >
        <div className="p-3 border-b border-border-muted space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-bold m-0">База данных</h1>
            <div className="flex items-center gap-2">
              {selected ? (
                <button
                  type="button"
                  className="btn btn-ghost text-xs"
                  title={panelFullscreen ? "Свернуть" : "Данные на весь экран"}
                  onClick={() => setPanelFullscreen((v) => !v)}
                >
                  <i
                    className={`bi ${panelFullscreen ? "bi-fullscreen-exit" : "bi-arrows-fullscreen"}`}
                    aria-hidden
                  />
                  {panelFullscreen ? "Свернуть" : "На весь экран"}
                </button>
              ) : null}
              <label className="flex items-center gap-1 text-[11px] text-secondary">
                <input
                  type="checkbox"
                  checked={focusMode}
                  onChange={(e) => setFocusMode(e.target.checked)}
                />
                Фокус связей
              </label>
            </div>
          </div>
          {!panelFullscreen ? (
            <input
              className="w-full text-sm"
              placeholder="Поиск таблицы…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          ) : null}
          {error ? <p className="text-error text-xs m-0">{error}</p> : null}
        </div>

        {!selected ? (
          <div className="db-side-scroll p-3">
            <p className="text-xs text-secondary m-0 mb-3">
              Выбери таблицу. Тяни схему — панорама, колесо — зум. Для удобной
              работы с данными открой таблицу и нажми «На весь экран».
            </p>
            <ul className="m-0 p-0 list-none space-y-1">
              {filteredTables.map((t) => (
                <li key={t.name}>
                  <button
                    type="button"
                    className="table-list-item"
                    onClick={() => {
                      setSelected(t.name);
                      setPage(1);
                    }}
                  >
                    <span className="font-mono text-xs">{t.name}</span>
                    <span className="text-[10px] text-secondary">
                      {t.columns.length} col
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-3 border-b border-border-muted space-y-2 shrink-0">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold m-0 font-mono">{selected}</h2>
                  <p className="text-[11px] text-secondary m-0 mt-1">
                    {selectedMeta?.columns.length ?? 0} колонок · {rows?.total ?? "…"}{" "}
                    строк
                    {panelFullscreen ? " · Esc — свернуть" : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost text-xs"
                  onClick={() => {
                    setPanelFullscreen(false);
                    setSelected(null);
                  }}
                >
                  ✕
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                <button type="button" className="btn btn-ghost text-[11px]" onClick={copySelect}>
                  Copy SELECT
                </button>
                <button
                  type="button"
                  className="btn btn-ghost text-[11px]"
                  onClick={() => {
                    setInsertValues({});
                    setInsertOpen(true);
                  }}
                >
                  Insert
                </button>
                <button
                  type="button"
                  className="btn btn-ghost text-[11px]"
                  onClick={() => {
                    setPage(1);
                    void api<TableRows>(
                      `/db/tables/${encodeURIComponent(selected)}/rows?page=1&page_size=25`,
                    ).then(setRows);
                  }}
                >
                  Refresh
                </button>
                {!panelFullscreen ? (
                  <button
                    type="button"
                    className="btn btn-ghost text-[11px]"
                    onClick={() => setPanelFullscreen(true)}
                  >
                    На весь экран
                  </button>
                ) : null}
              </div>
            </div>

            <div className="db-side-scroll">
              <div className="p-3 border-b border-border-muted">
                <h3 className="meta-label">Колонки</h3>
                <ul className="m-0 p-0 list-none space-y-1 text-xs">
                  {selectedMeta?.columns.map((c) => (
                    <li key={c.name} className="flex gap-2">
                      <span className="font-mono">
                        {c.is_primary_key ? "◆ " : ""}
                        {c.name}
                      </span>
                      <span className="text-secondary truncate">{c.data_type}</span>
                    </li>
                  ))}
                </ul>
                {related.length > 0 ? (
                  <>
                    <h3 className="meta-label mt-3">Связи</h3>
                    <ul className="m-0 p-0 list-none space-y-1 text-xs">
                      {related.map((fk) => (
                        <li key={`${fk.constraint_name}-${fk.from_column}`}>
                          <button
                            type="button"
                            className="text-left hover:underline font-mono"
                            onClick={() => {
                              setSelected(
                                fk.from_table === selected ? fk.to_table : fk.from_table,
                              );
                              setPage(1);
                            }}
                          >
                            {fk.from_table}.{fk.from_column} → {fk.to_table}.
                            {fk.to_column}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </div>

              <div className="px-3 py-2 flex items-center justify-between border-b border-border-muted sticky top-0 bg-white z-[1]">
                <h3 className="meta-label m-0">Данные</h3>
                <div className="flex gap-1">
                  <button
                    type="button"
                    className="btn btn-ghost text-xs"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    ‹
                  </button>
                  <span className="text-xs text-secondary tabular-nums px-1 self-center">
                    {page}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost text-xs"
                    disabled={!rows || page * rows.page_size >= rows.total}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    ›
                  </button>
                </div>
              </div>
              <div>
                {rows ? (
                  <table className="data-table">
                    <thead>
                      <tr>
                        {rows.columns.map((c) => (
                          <th key={c}>{c}</th>
                        ))}
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.rows.map((row, idx) => {
                        const pk: Record<string, unknown> = {};
                        for (const k of rows.primary_key) pk[k] = row[k];
                        return (
                          <tr key={idx}>
                            {rows.columns.map((c) => (
                              <td
                                key={c}
                                className="cursor-pointer max-w-[120px] truncate"
                                title="Клик — редактировать поле"
                                onClick={() =>
                                  setEditCell({
                                    pk,
                                    column: c,
                                    value: row[c] == null ? "" : String(row[c]),
                                  })
                                }
                              >
                                {row[c] == null ? (
                                  <span className="text-secondary">NULL</span>
                                ) : (
                                  String(row[c])
                                )}
                              </td>
                            ))}
                            <td className="whitespace-nowrap">
                              {rows.primary_key.length > 0 ? (
                                <div className="flex gap-1">
                                  <button
                                    type="button"
                                    className="btn btn-ghost text-xs"
                                    title="Редактировать строку"
                                    onClick={() => openEditRow(pk, row)}
                                  >
                                    ✎
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost text-xs"
                                    title="Удалить"
                                    onClick={() => deleteRow(pk)}
                                  >
                                    ⌫
                                  </button>
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-secondary p-4">Загрузка…</p>
                )}
              </div>
            </div>
          </div>
        )}
      </aside>

      <div
        ref={canvasRef}
        className="schema-canvas db-canvas"
        onPointerDown={(e) => {
          if (e.button !== 0 && e.button !== 1) return;
          const target = e.target as HTMLElement;
          if (
            target.closest(
              "button, a, input, textarea, select, label, .canvas-hint",
            )
          ) {
            return;
          }
          const node = target.closest(".schema-node") as HTMLElement | null;
          const nodeName = node?.dataset.table ?? null;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          startPan(e.clientX, e.clientY, e.pointerId, nodeName);
        }}
        onPointerMove={(e) => {
          if (!drag.current || drag.current.pointerId !== e.pointerId) return;
          movePan(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (drag.current?.pointerId === e.pointerId) {
            try {
              (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
            } catch {
              /* ignore */
            }
            endPan();
          }
        }}
        onPointerCancel={(e) => {
          if (drag.current?.pointerId === e.pointerId) endPan();
        }}
      >
        <div
          className="schema-world"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
            willChange: "transform",
          }}
        >
          <svg className="schema-edges" aria-hidden>
            <defs>
              <marker
                id="fk-arrow"
                markerWidth="8"
                markerHeight="8"
                refX="6"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L6,3 L0,6 Z" fill="rgba(0,0,0,0.4)" />
              </marker>
            </defs>
            {schema?.foreign_keys.map((fk) => {
              const from = positions.get(fk.from_table);
              const to = positions.get(fk.to_table);
              if (!from || !to) return null;
              const x1 = from.x;
              const y1 = from.y + from.h / 2;
              const x2 = to.x + to.w;
              const y2 = to.y + to.h / 2;
              const mid = (x1 + x2) / 2;
              const active =
                selected === fk.from_table || selected === fk.to_table;
              return (
                <path
                  key={`${fk.constraint_name}-${fk.from_column}-${fk.to_column}`}
                  d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={active ? "#111" : "rgba(0,0,0,0.18)"}
                  strokeWidth={active ? 2.25 : 1.4}
                  markerEnd="url(#fk-arrow)"
                />
              );
            })}
          </svg>

          {[...positions.entries()].map(([name, pos]) => {
            const t = schema?.tables.find((x) => x.name === name);
            if (!t) return null;
            const dim =
              query.trim() &&
              !t.name.toLowerCase().includes(query.trim().toLowerCase());
            return (
              <div
                key={name}
                data-table={name}
                className={`schema-node ${selected === name ? "active" : ""} ${dim ? "dimmed" : ""}`}
                style={{ left: pos.x, top: pos.y, width: pos.w, height: pos.h }}
              >
                <h4>{name}</h4>
                <ul>
                  {t.columns.slice(0, 7).map((c) => (
                    <li key={c.name}>
                      {c.is_primary_key ? "◆ " : ""}
                      {c.name}
                      <span className="opacity-55"> · {c.data_type}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div
          className="canvas-hint"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="btn btn-ghost text-xs"
            onClick={(e) => {
              e.stopPropagation();
              const next = { pan: { x: 24, y: 24 }, scale: 0.85 };
              viewRef.current = next;
              setScale(next.scale);
              setPan(next.pan);
            }}
          >
            Reset
          </button>
          <span className="text-xs text-secondary tabular-nums">
            {Math.round(scale * 100)}%
          </span>
        </div>
      </div>

      {editCell ? (
        <>
          <div className="drawer-backdrop" onClick={() => setEditCell(null)} />
          <aside className="drawer space-y-4">
            <h3 className="font-bold m-0">Редактировать {editCell.column}</h3>
            <p className="text-[11px] text-secondary m-0">
              Клик по ячейке открывает поле. Пустое значение сохранится как пустая строка.
            </p>
            {error ? <p className="text-error text-xs m-0">{error}</p> : null}
            <label className="field">
              <span className="text-xs text-secondary">Значение</span>
              <textarea
                rows={4}
                value={editCell.value}
                onChange={(e) => setEditCell({ ...editCell, value: e.target.value })}
                autoFocus
              />
            </label>
            <div className="flex gap-2">
              <button type="button" className="btn" onClick={saveEdit}>
                Сохранить
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditCell(null)}
              >
                Отмена
              </button>
            </div>
          </aside>
        </>
      ) : null}

      {editRow && selectedMeta ? (
        <>
          <div className="drawer-backdrop" onClick={() => setEditRow(null)} />
          <aside className="drawer space-y-3">
            <h3 className="font-bold m-0">Редактировать строку</h3>
            {error ? <p className="text-error text-xs m-0">{error}</p> : null}
            {selectedMeta.columns.map((c) => {
              const isPk = c.name in editRow.pk;
              return (
                <label key={c.name} className="field">
                  <span className="text-xs text-secondary">
                    {c.is_primary_key ? "◆ " : ""}
                    {c.name} · {c.data_type}
                    {isPk ? " (PK)" : ""}
                  </span>
                  <input
                    value={editRow.values[c.name] ?? ""}
                    disabled={isPk}
                    onChange={(e) =>
                      setEditRow({
                        ...editRow,
                        values: { ...editRow.values, [c.name]: e.target.value },
                      })
                    }
                  />
                </label>
              );
            })}
            <div className="flex gap-2 sticky bottom-0 bg-white pt-2">
              <button type="button" className="btn" onClick={saveEditRow}>
                Сохранить
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditRow(null)}
              >
                Отмена
              </button>
            </div>
          </aside>
        </>
      ) : null}

      {insertOpen && selectedMeta ? (
        <>
          <div className="drawer-backdrop" onClick={() => setInsertOpen(false)} />
          <aside className="drawer space-y-3">
            <h3 className="font-bold m-0">Insert → {selected}</h3>
            {selectedMeta.columns.map((c) => (
              <label key={c.name} className="field">
                <span className="text-xs text-secondary">
                  {c.name} · {c.data_type}
                </span>
                <input
                  value={insertValues[c.name] ?? ""}
                  onChange={(e) =>
                    setInsertValues((prev) => ({ ...prev, [c.name]: e.target.value }))
                  }
                />
              </label>
            ))}
            <button type="button" className="btn" onClick={insertRow}>
              Создать строку
            </button>
          </aside>
        </>
      ) : null}
    </div>
  );
}
