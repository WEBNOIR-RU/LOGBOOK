import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  markdownToReportHtml,
  parseTranscription,
  reportHtmlToMarkdown,
} from "../../lib/reportMarkdown";
import type { Document } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";
import { Skeleton } from "../ui/Skeleton";

type DocTab = "report" | "transcription";

const toolbarEase = [0.2, 1, 0.2, 1] as const;

function isPipelinePending(status?: string): boolean {
  return status === "uploaded" || status === "processing";
}

const toolbarItemMotion = {
  initial: { opacity: 0, scale: 0.88, x: 8 },
  animate: { opacity: 1, scale: 1, x: 0 },
  exit: { opacity: 0, scale: 0.88, x: 8 },
  transition: { duration: 0.22, ease: toolbarEase },
};

interface DocumentViewProps {
  document: Document;
  folderTitle?: string | null;
  /** company — корпоративный тон оформления */
  tone?: "personal" | "company";
  /** Owner-only report editing (default true) */
  canEditReport?: boolean;
  /** Rename file title (default: same as canEditReport) */
  canRename?: boolean;
  onBack: () => void;
  onUpdateReport: (reportMarkdown: string) => void;
  onRenameTitle?: (title: string) => void | Promise<void>;
}

const SPEAKER_TONES = [
  "bg-accent-blue/12 text-accent-blue",
  "bg-accent-emerald/12 text-accent-emerald",
  "bg-accent-purple/12 text-accent-purple",
  "bg-secondary-container text-secondary",
] as const;

function speakerTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash + name.charCodeAt(i) * (i + 1)) % SPEAKER_TONES.length;
  }
  return SPEAKER_TONES[hash];
}

function speakerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function ReportArticle({ html }: { html: string }) {
  if (!html.trim()) {
    return (
      <div className="flex h-full min-h-[240px] items-center justify-center px-6 text-center">
        <p className="text-[12px] text-on-surface-variant opacity-55">
          Отчёт для этого файла пока отсутствует.
        </p>
      </div>
    );
  }

  return (
    <article
      className="report-article px-4 py-5 min-[1920px]:px-5 min-[1920px]:py-6"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function AnalyzingPanel({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div
      className="flex min-h-full flex-col px-4 py-5 min-[1920px]:px-5 min-[1920px]:py-6"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="mb-6 flex items-start gap-3">
        <motion.div
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant"
          animate={{ rotate: 360 }}
          transition={{ duration: 1.4, ease: "linear", repeat: Infinity }}
          aria-hidden
        >
          <Icon name="progress_activity" className="text-[18px]" />
        </motion.div>
        <div className="min-w-0">
          <motion.p
            className="text-[13px] font-bold text-on-surface"
            animate={{ opacity: [0.72, 1, 0.72] }}
            transition={{ duration: 2.2, ease: "easeInOut", repeat: Infinity }}
          >
            {title}
          </motion.p>
          <p className="mt-1 text-[11px] leading-relaxed text-on-surface-variant opacity-65">
            {subtitle}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-5 w-[72%]" />
        <div className="space-y-2.5 pt-1">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-[94%]" />
          <Skeleton className="h-3 w-[88%]" />
          <Skeleton className="h-3 w-[61%]" />
        </div>
        <div className="space-y-2.5 pt-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-[90%]" />
          <Skeleton className="h-3 w-[76%]" />
        </div>
        <div className="space-y-2.5 pt-3">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-3 w-[85%]" />
          <Skeleton className="h-3 w-[70%]" />
        </div>
      </div>
    </div>
  );
}

const BLOCK_TYPES = [
  { value: "p", label: "Абзац" },
  { value: "h1", label: "Заголовок 1" },
  { value: "h2", label: "Заголовок 2" },
  { value: "h3", label: "Заголовок 3" },
  { value: "blockquote", label: "Цитата" },
] as const;

function ReportEditor({
  html,
  onChangeHtml,
}: {
  html: string;
  onChangeHtml: (html: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const primed = useRef(false);
  const [blockType, setBlockType] = useState<string>("p");

  useEffect(() => {
    if (!ref.current || primed.current) return;
    ref.current.innerHTML = html || "<p><br></p>";
    primed.current = true;
  }, [html]);

  const syncHtml = () => {
    if (ref.current) onChangeHtml(ref.current.innerHTML);
  };

  const run = (command: string, value?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, value);
    syncHtml();
  };

  const insertTable = () => {
    ref.current?.focus();
    const tableHtml =
      "<table><thead><tr><th>Колонка 1</th><th>Колонка 2</th></tr></thead>" +
      "<tbody><tr><td></td><td></td></tr><tr><td></td><td></td></tr></tbody></table><p><br></p>";
    document.execCommand("insertHTML", false, tableHtml);
    syncHtml();
  };

  const insertChecklist = () => {
    ref.current?.focus();
    document.execCommand(
      "insertHTML",
      false,
      '<ul data-checklist="true"><li>☐ Пункт</li></ul><p><br></p>',
    );
    syncHtml();
  };

  const insertCode = () => {
    ref.current?.focus();
    document.execCommand(
      "insertHTML",
      false,
      "<pre><code>код</code></pre><p><br></p>",
    );
    syncHtml();
  };

  const insertLink = () => {
    const url = window.prompt("URL ссылки", "https://");
    if (!url) return;
    run("createLink", url);
  };

  const applyBlockType = (value: string) => {
    setBlockType(value);
    run("formatBlock", value);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-border-muted bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-border-muted bg-white px-1.5 py-1 shadow-sm">
          <ToolbarIconButton label="Отменить" onClick={() => run("undo")}>
            <Icon name="undo" className="text-[15px]" />
          </ToolbarIconButton>
          <ToolbarIconButton label="Повторить" onClick={() => run("redo")}>
            <Icon name="redo" className="text-[15px]" />
          </ToolbarIconButton>

          <ToolbarDivider />

          <label className="relative mx-0.5 flex h-8 min-w-[7.5rem] items-center">
            <span className="sr-only">Тип блока</span>
            <select
              value={blockType}
              onMouseDown={(event) => event.stopPropagation()}
              onChange={(event) => applyBlockType(event.target.value)}
              className="h-8 w-full appearance-none rounded-md border-0 bg-transparent py-0 pl-2 pr-7 text-[12px] text-on-surface-variant outline-none hover:bg-surface-container"
            >
              {BLOCK_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
            <Icon
              name="expand_more"
              className="pointer-events-none absolute right-1.5 text-[12px] text-on-surface-variant opacity-55"
            />
          </label>

          <ToolbarDivider />

          <ToolbarIconButton label="Жирный" onClick={() => run("bold")}>
            <span className="text-[13px] font-bold leading-none">B</span>
          </ToolbarIconButton>
          <ToolbarIconButton label="Курсив" onClick={() => run("italic")}>
            <span className="text-[13px] italic leading-none">I</span>
          </ToolbarIconButton>
          <ToolbarIconButton
            label="Подчёркнутый"
            onClick={() => run("underline")}
          >
            <span className="text-[13px] leading-none underline">U</span>
          </ToolbarIconButton>

          <ToolbarDivider />

          <ToolbarIconButton
            label="Маркированный список"
            onClick={() => run("insertUnorderedList")}
          >
            <Icon name="format_list_bulleted" className="text-[15px]" />
          </ToolbarIconButton>
          <ToolbarIconButton
            label="Нумерованный список"
            onClick={() => run("insertOrderedList")}
          >
            <Icon name="format_list_numbered" className="text-[15px]" />
          </ToolbarIconButton>
          <ToolbarIconButton label="Чеклист" onClick={insertChecklist}>
            <Icon name="checklist" className="text-[15px]" />
          </ToolbarIconButton>
          <ToolbarIconButton label="Ссылка" onClick={insertLink}>
            <Icon name="link" className="text-[15px]" />
          </ToolbarIconButton>

          <ToolbarDivider />

          <ToolbarIconButton label="Таблица" onClick={insertTable}>
            <Icon name="table" className="text-[15px]" />
          </ToolbarIconButton>
          <ToolbarIconButton label="Код" onClick={insertCode}>
            <Icon name="code" className="text-[15px]" />
          </ToolbarIconButton>
        </div>
      </div>

      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Визуальный редактор отчёта"
        onInput={syncHtml}
        className="report-article report-editor min-h-0 flex-1 overflow-y-auto px-4 py-5 outline-none min-[1920px]:px-5 min-[1920px]:py-6"
      />
    </div>
  );
}

function ToolbarDivider() {
  return <span className="mx-1 h-5 w-px shrink-0 bg-border-muted" aria-hidden />;
}

function ToolbarIconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
    >
      {children}
    </button>
  );
}

function TranscriptionTimeline({ raw }: { raw: string }) {
  const cues = parseTranscription(raw);

  if (cues.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center">
        <p className="text-[12px] text-on-surface-variant opacity-55">
          Транскрибация для этого файла пока отсутствует.
        </p>
      </div>
    );
  }

  return (
    <div className="px-4 py-5 min-[1920px]:px-5 min-[1920px]:py-6">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-variant opacity-45">
            Транскрибация
          </p>
          <p className="mt-1 text-[13px] font-bold text-on-surface">
            {cues.length} реплик · по таймкоду записи
          </p>
        </div>
      </div>

      <ol className="relative space-y-0 border-l border-border-muted pl-5">
        {cues.map((cue, index) => (
          <li key={`${cue.time}-${index}`} className="relative pb-5 last:pb-0">
            <span className="absolute -left-[23px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-accent-blue shadow-sm" />
            <div className="rounded-2xl border border-border-muted bg-white/90 p-3.5 shadow-sm">
              <div className="mb-2 flex items-center gap-2.5">
                <div
                  className={[
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                    speakerTone(cue.speaker),
                  ].join(" ")}
                >
                  {speakerInitials(cue.speaker)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-bold text-on-surface">
                    {cue.speaker}
                  </p>
                  {cue.time && (
                    <p className="font-mono text-[10px] text-on-surface-variant opacity-50">
                      {cue.time}
                    </p>
                  )}
                </div>
              </div>
              <p className="text-[12px] leading-relaxed text-on-surface/90">
                {cue.text}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function DocumentView({
  document,
  folderTitle,
  tone = "personal",
  canEditReport = true,
  canRename,
  onBack,
  onUpdateReport,
  onRenameTitle,
}: DocumentViewProps) {
  const isCompany = tone === "company";
  const allowRename = (canRename ?? canEditReport) && Boolean(onRenameTitle);
  const [tab, setTab] = useState<DocTab>("report");
  const [isEditing, setIsEditing] = useState(false);
  const [editorHtml, setEditorHtml] = useState("");
  const [backConfirmOpen, setBackConfirmOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameSaving, setRenameSaving] = useState(false);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const renameActiveRef = useRef(false);
  const tabsId = useId();

  const reportHtml = markdownToReportHtml(document.reportMarkdown ?? "");
  const hasReport = Boolean(document.reportMarkdown?.trim());
  const hasTranscription = Boolean(document.transcription?.trim());
  const pipelinePending = isPipelinePending(document.apiStatus);
  const reportAnalyzing = pipelinePending && !hasReport;
  const transcriptionAnalyzing = pipelinePending && !hasTranscription;
  const statusLabel = reportAnalyzing
    ? "Анализ"
    : transcriptionAnalyzing && tab === "transcription"
      ? "Анализ"
      : document.tag;

  useEffect(() => {
    setTab("report");
    setIsEditing(false);
    renameActiveRef.current = false;
    setIsRenaming(false);
    setRenameDraft(document.title);
    setEditorHtml(markdownToReportHtml(document.reportMarkdown ?? ""));
  }, [document.id, document.reportMarkdown, document.title]);

  useEffect(() => {
    if (!isRenaming) return;
    const input = renameInputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [isRenaming]);

  const startRenaming = () => {
    if (!allowRename || renameSaving) return;
    renameActiveRef.current = true;
    setRenameDraft(document.title);
    setIsRenaming(true);
  };

  const cancelRenaming = () => {
    if (renameSaving) return;
    renameActiveRef.current = false;
    setIsRenaming(false);
    setRenameDraft(document.title);
  };

  const saveRenaming = async () => {
    if (!renameActiveRef.current || !onRenameTitle || renameSaving) return;
    const nextTitle = renameDraft.trim();
    if (!nextTitle) {
      renameInputRef.current?.focus();
      return;
    }
    if (nextTitle === document.title) {
      renameActiveRef.current = false;
      setIsRenaming(false);
      return;
    }
    setRenameSaving(true);
    try {
      await onRenameTitle(nextTitle);
      renameActiveRef.current = false;
      setIsRenaming(false);
    } catch {
      renameInputRef.current?.focus();
    } finally {
      setRenameSaving(false);
    }
  };

  const startEditing = () => {
    if (reportAnalyzing) return;
    setEditorHtml(markdownToReportHtml(document.reportMarkdown ?? ""));
    setIsEditing(true);
    setTab("report");
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setEditorHtml(markdownToReportHtml(document.reportMarkdown ?? ""));
  };

  const currentEditorMarkdown = () => {
    const host = window.document.createElement("div");
    host.innerHTML = editorHtml;
    return reportHtmlToMarkdown(host);
  };

  const hasUnsavedChanges = () =>
    currentEditorMarkdown().trim() !== (document.reportMarkdown ?? "").trim();

  const saveEditing = () => {
    onUpdateReport(currentEditorMarkdown());
    setIsEditing(false);
  };

  const handleBack = () => {
    if (!isEditing) {
      onBack();
      return;
    }

    if (!hasUnsavedChanges()) {
      cancelEditing();
      onBack();
      return;
    }

    setBackConfirmOpen(true);
  };

  const handleSaveAndBack = () => {
    saveEditing();
    setBackConfirmOpen(false);
    onBack();
  };

  const handleExitWithoutSaving = () => {
    cancelEditing();
    setBackConfirmOpen(false);
    onBack();
  };

  const downloadCurrent = () => {
    const safeName = document.title
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 80) || "document";

    const isReport = tab === "report";
    const content = isReport
      ? (document.reportMarkdown ?? "").trim()
      : (document.transcription ?? "").trim();
    if (!content) return;

    const blob = new Blob(["\uFEFF" + content], {
      type: isReport ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = isReport
      ? `${safeName}-report.md`
      : `${safeName}-transcription.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={[
        "relative flex h-full min-h-0 w-full flex-col overflow-hidden px-1 pt-[5px] pb-0 md:pl-4 md:pr-[5px] md:pb-4",
        isCompany ? "border-r border-blue-50" : "",
      ].join(" ")}
    >
      {/*
        View mode: one scroll root so the toolbar (back / tabs / actions)
        moves with the report. Edit mode keeps the toolbar fixed and scrolls
        only inside the editor.
      */}
      <div
        data-workspace-scroll={!isEditing ? "true" : undefined}
        className={
          isEditing
            ? "flex min-h-0 flex-1 flex-col overflow-hidden"
            : "no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
        }
      >
      <LayoutGroup id={`${tabsId}-toolbar`}>
        <div className="mb-3 flex shrink-0 flex-wrap items-center gap-1.5 min-[1920px]:gap-2">
          <button
            type="button"
            onClick={handleBack}
            className={[
              "flex h-8 shrink-0 items-center gap-1.5 border bg-white px-2.5 transition-colors min-[1920px]:h-9 min-[1920px]:px-3",
              isCompany
                ? "rounded-md border-blue-100 hover:bg-blue-50/70"
                : "rounded-full border-border-muted hover:bg-surface-container",
            ].join(" ")}
            aria-label={folderTitle ? "К папке" : "Назад"}
            title={folderTitle ? "К папке" : "Назад"}
          >
            <Icon
              name="arrow_back"
              className="text-[16px] min-[1920px]:text-[18px]"
            />
            <span className="text-[10px] font-bold min-[1920px]:text-[12px]">
              {folderTitle ? "К папке" : "Назад"}
            </span>
          </button>

          <div className="mr-auto min-w-0 flex-1 px-1">
            {isRenaming ? (
              <form
                className="flex min-w-0 items-center gap-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveRenaming();
                }}
              >
                <input
                  ref={renameInputRef}
                  type="text"
                  value={renameDraft}
                  maxLength={512}
                  disabled={renameSaving}
                  onChange={(event) => setRenameDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      cancelRenaming();
                    }
                  }}
                  onBlur={() => {
                    void saveRenaming();
                  }}
                  aria-label="Название файла"
                  className="min-w-0 flex-1 rounded-md border border-border-muted bg-white px-2 py-0.5 text-[13px] font-bold leading-tight text-on-surface outline-none ring-primary/20 focus:ring-2 disabled:opacity-60 min-[1920px]:text-[15px]"
                />
              </form>
            ) : (
              <div className="flex min-w-0 items-center gap-1">
                <h1 className="min-w-0 truncate text-[13px] font-bold leading-tight text-on-surface min-[1920px]:text-[15px]">
                  {document.title}
                </h1>
                {allowRename ? (
                  <button
                    type="button"
                    onClick={startRenaming}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                    aria-label="Редактировать название файла"
                    title="Переименовать"
                  >
                    <Icon name="pencil" className="text-[14px]" />
                  </button>
                ) : null}
              </div>
            )}
            <div className="flex h-3.5 items-center gap-1.5 min-[1920px]:h-4">
              <p className="min-w-0 truncate text-[9px] font-medium uppercase tracking-[0.12em] text-on-surface-variant opacity-50 min-[1920px]:text-[10px]">
                {statusLabel}
                {folderTitle ? ` · ${folderTitle}` : ""}
                {" · "}
                {document.dateLabel}
              </p>
              <AnimatePresence initial={false}>
                {pipelinePending && (
                  <motion.span
                    key="analyzing-label"
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ duration: 0.2, ease: toolbarEase }}
                    className="shrink-0 rounded-full bg-secondary-container px-1.5 text-[8px] font-light leading-[14px] text-secondary min-[1920px]:text-[9px] min-[1920px]:leading-[16px]"
                  >
                    идёт анализ
                  </motion.span>
                )}
                {isEditing && (
                  <motion.span
                    key="editing-label"
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ duration: 0.2, ease: toolbarEase }}
                    className="shrink-0 rounded-full bg-error/10 px-1.5 text-[8px] font-light leading-[14px] text-error min-[1920px]:text-[9px] min-[1920px]:leading-[16px]"
                  >
                    режим редактирования
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="flex w-full shrink-0 items-center justify-end gap-1.5 overflow-x-auto min-[1920px]:gap-2 sm:ml-auto sm:w-auto">
            <div
              role="tablist"
              aria-label="Разделы документа"
              className={[
                "relative flex h-8 shrink-0 items-center border bg-white p-0.5 min-[1920px]:h-9",
                isCompany
                  ? "rounded-md border-blue-100"
                  : "rounded-full border-border-muted",
              ].join(" ")}
            >
              {(
                [
                  { id: "report" as const, label: "Отчёт" },
                  { id: "transcription" as const, label: "Транскрибация" },
                ] as const
              ).map((item) => {
                const selected = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    id={`${tabsId}-${item.id}`}
                    aria-selected={selected}
                    disabled={item.id === "transcription" && isEditing}
                    onClick={() => setTab(item.id)}
                    className={[
                      "relative z-10 h-full px-3 text-[10px] font-bold transition-colors min-[1920px]:text-[11px] disabled:opacity-40",
                      isCompany ? "rounded-md" : "rounded-full",
                      selected
                        ? "text-on-primary"
                        : "text-on-surface-variant hover:text-on-surface",
                    ].join(" ")}
                  >
                    {selected && (
                      <motion.span
                        layoutId="doc-tab-pill"
                        className={[
                          "absolute inset-0 -z-10",
                          isCompany
                            ? "rounded-md bg-accent-blue"
                            : "rounded-full bg-primary",
                        ].join(" ")}
                        transition={{ duration: 0.28, ease: toolbarEase }}
                      />
                    )}
                    {item.label}
                  </button>
                );
              })}
            </div>

            <motion.button
              type="button"
              layout
              onClick={downloadCurrent}
              disabled={
                isEditing ||
                (tab === "report" ? reportAnalyzing || !hasReport : transcriptionAnalyzing || !hasTranscription)
              }
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-muted bg-white transition-colors hover:bg-surface-container disabled:opacity-40 min-[1920px]:h-9 min-[1920px]:w-9"
              aria-label={
                tab === "report" ? "Скачать отчёт" : "Скачать транскрибацию"
              }
              title={
                tab === "report" ? "Скачать отчёт" : "Скачать транскрибацию"
              }
              transition={{ duration: 0.22, ease: toolbarEase }}
            >
              <Icon
                name="download"
                className="text-[15px] min-[1920px]:text-[16px]"
              />
            </motion.button>

            <AnimatePresence mode="popLayout" initial={false}>
              {tab === "report" &&
                canEditReport &&
                (isEditing ? (
                  <motion.div
                    key="edit-actions"
                    className="flex shrink-0 items-center gap-1.5 min-[1920px]:gap-2"
                    {...toolbarItemMotion}
                  >
                    <button
                      type="button"
                      onClick={cancelEditing}
                      className="flex h-8 items-center gap-1 rounded-full border border-border-muted bg-white px-3 text-[10px] font-bold transition-colors hover:bg-surface-container min-[1920px]:h-9 min-[1920px]:px-3.5 min-[1920px]:text-[11px]"
                    >
                      Отмена
                    </button>
                    <button
                      type="button"
                      onClick={saveEditing}
                      className="flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-[10px] font-bold text-on-primary transition-opacity hover:opacity-90 min-[1920px]:px-3.5 min-[1920px]:py-2 min-[1920px]:text-[12px]"
                    >
                      Сохранить
                    </button>
                  </motion.div>
                ) : (
                  <motion.button
                    key="edit-start"
                    type="button"
                    onClick={startEditing}
                    disabled={reportAnalyzing || !hasReport}
                    className="flex h-8 shrink-0 items-center gap-1 rounded-full border border-border-muted bg-white px-3 text-[10px] font-bold transition-colors hover:bg-surface-container disabled:opacity-40 min-[1920px]:h-9 min-[1920px]:px-3.5 min-[1920px]:text-[11px]"
                    {...toolbarItemMotion}
                  >
                    <Icon name="pencil" className="text-[14px]" />
                    Редактировать
                  </motion.button>
                ))}
            </AnimatePresence>
          </div>
        </div>
      </LayoutGroup>

      <div
        className={[
          "relative rounded-2xl border border-border-muted bg-white shadow-sm",
          isEditing
            ? "min-h-0 flex-1 overflow-hidden"
            : "mb-1 overflow-visible md:mb-0",
        ].join(" ")}
      >
        <div
          className={[
            "bg-[linear-gradient(180deg,#fff_0%,#fafaf9_100%)]",
            isEditing ? "h-full overflow-hidden" : "",
          ].join(" ")}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${tab}-${
                isEditing
                  ? "edit"
                  : (tab === "report" ? reportAnalyzing : transcriptionAnalyzing)
                    ? "analyzing"
                    : "view"
              }`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: toolbarEase }}
              className={isEditing ? "h-full" : undefined}
            >
              {tab === "report" ? (
                isEditing ? (
                  <ReportEditor
                    key={`${document.id}-edit`}
                    html={editorHtml}
                    onChangeHtml={setEditorHtml}
                  />
                ) : reportAnalyzing ? (
                  <AnalyzingPanel
                    title="Готовим отчёт"
                    subtitle="Распознаём речь и собираем протокол. Это может занять пару минут — экран обновится сам."
                  />
                ) : (
                  <ReportArticle html={reportHtml} />
                )
              ) : transcriptionAnalyzing ? (
                <AnalyzingPanel
                  title="Готовим транскрибацию"
                  subtitle="Идёт распознавание речи. Текст появится здесь автоматически."
                />
              ) : (
                <TranscriptionTimeline raw={document.transcription ?? ""} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      </div>

      <Modal
        open={backConfirmOpen}
        onClose={() => setBackConfirmOpen(false)}
        panelClassName="max-w-md"
      >
        <h3 className="mb-2 text-lg font-semibold text-gray-800">
          Сохранить изменения?
        </h3>
        <p className="mb-6 text-sm leading-relaxed text-gray-500">
          В отчёте есть несохранённые изменения. Сохранить их перед выходом?
        </p>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setBackConfirmOpen(false)}
              className="h-10 rounded-full border border-border-muted bg-white text-[13px] font-bold text-on-surface transition-colors hover:bg-surface-container"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={handleSaveAndBack}
              className="h-10 rounded-full bg-primary text-[13px] font-bold text-on-primary transition-opacity hover:opacity-90"
            >
              Сохранить
            </button>
          </div>
          <button
            type="button"
            onClick={handleExitWithoutSaving}
            className="h-9 rounded-full text-[12px] font-semibold text-on-surface-variant transition-colors hover:bg-error-container/25 hover:text-on-error-container"
          >
            Выйти без сохранения
          </button>
        </div>
      </Modal>
    </div>
  );
}
