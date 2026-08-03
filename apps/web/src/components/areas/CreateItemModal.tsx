import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  FOLDER_COVERS,
  pickRandomFolderCover,
} from "../../data/folderCovers";
import type { DocumentTag } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

/** `null` — случайная обложка при создании */
type CoverSelection = null | number;

const PROTOCOL_TYPES = [
  "Полный протокол встречи",
  "Краткий протокол",
  "Протокол решений",
  "Заметка",
  "Отчёт",
] as const;

type ProtocolType = (typeof PROTOCOL_TYPES)[number];

const TEMPLATE_OPTIONS = [
  { id: "context", label: "Контекст встречи", defaultChecked: true },
  {
    id: "discussion",
    label: "Ход обсуждения (детализация)",
    defaultChecked: true,
  },
  { id: "decisions", label: "Решения", defaultChecked: false },
  {
    id: "actions",
    label: "План действий / задачи",
    defaultChecked: true,
  },
  {
    id: "risks",
    label: "Открытые вопросы и риски",
    defaultChecked: true,
  },
  {
    id: "notes",
    label: "Важные заметки и инсайты",
    defaultChecked: false,
  },
] as const;

const PROTOCOL_TO_TAG: Record<ProtocolType, DocumentTag> = {
  "Полный протокол встречи": "Протокол",
  "Краткий протокол": "Протокол",
  "Протокол решений": "Протокол",
  Заметка: "Заметка",
  Отчёт: "Отчёт",
};

const MEDIA_ACCEPT =
  "audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.mp4,.webm,.mov,.mkv,.avi";

/** Fallback when usage meters are unavailable (Free tier). */
const DEFAULT_MAX_UPLOAD_MB = 50;

function isAudioOrVideoFile(file: File): boolean {
  if (file.type.startsWith("audio/") || file.type.startsWith("video/")) {
    return true;
  }
  // Some browsers leave type empty — fall back to extension.
  return /\.(mp3|wav|m4a|aac|ogg|flac|wma|mp4|webm|mov|mkv|avi|m4v)$/i.test(
    file.name,
  );
}

export type CreateItemSubmitPayload = {
  title: string;
  subtitle: string;
  tag: DocumentTag;
  coverUrl?: string;
  file?: File;
};

export type CreateItemSubmitOptions = {
  onUploadProgress?: (percent: number) => void;
};

interface CreateItemModalProps {
  open: boolean;
  mode: "folder" | "file";
  folderTitle?: string;
  /** Выбор папки при создании файла с главной компании */
  folderOptions?: { id: string; title: string }[];
  selectedFolderId?: string;
  onFolderChange?: (folderId: string) => void;
  /** Max upload size from plan (`max_upload_mb`); defaults to Free. */
  maxUploadMb?: number;
  onClose: () => void;
  onSubmit: (
    payload: CreateItemSubmitPayload,
    options?: CreateItemSubmitOptions,
  ) => void | Promise<void>;
}

export function CreateItemModal({
  open,
  mode,
  folderTitle,
  folderOptions,
  selectedFolderId,
  onFolderChange,
  maxUploadMb = DEFAULT_MAX_UPLOAD_MB,
  onClose,
  onSubmit,
}: CreateItemModalProps) {
  const maxUploadBytes = Math.max(1, maxUploadMb) * 1024 * 1024;
  const maxUploadLabel =
    maxUploadMb >= 1024
      ? `${(maxUploadMb / 1024).toFixed(maxUploadMb % 1024 === 0 ? 0 : 1)} ГБ`
      : `${maxUploadMb} МБ`;
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [protocolType, setProtocolType] =
    useState<ProtocolType>("Полный протокол встречи");
  const [templateSettings, setTemplateSettings] = useState<
    Record<string, boolean>
  >(() =>
    Object.fromEntries(
      TEMPLATE_OPTIONS.map((option) => [option.id, option.defaultChecked]),
    ),
  );
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [isDropActive, setIsDropActive] = useState(false);
  const [isTemplateOpen, setIsTemplateOpen] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [coverSelection, setCoverSelection] = useState<CoverSelection>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadPhase, setUploadPhase] = useState<
    "idle" | "uploading" | "processing"
  >("idle");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileErrorTimerRef = useRef<number | null>(null);

  const isFolder = mode === "folder";
  const isBusy = isSubmitting;

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setSubtitle("");
    setProtocolType("Полный протокол встречи");
    setTemplateSettings(
      Object.fromEntries(
        TEMPLATE_OPTIONS.map((option) => [option.id, option.defaultChecked]),
      ),
    );
    setAttachedFile(null);
    setIsDropActive(false);
    setIsTemplateOpen(false);
    setHasError(false);
    setFileError(null);
    setCoverSelection(null);
    setIsSubmitting(false);
    setUploadPercent(0);
    setUploadPhase("idle");
    if (fileErrorTimerRef.current !== null) {
      window.clearTimeout(fileErrorTimerRef.current);
      fileErrorTimerRef.current = null;
    }
  }, [open, mode]);

  useEffect(() => {
    return () => {
      if (fileErrorTimerRef.current !== null) {
        window.clearTimeout(fileErrorTimerRef.current);
      }
    };
  }, []);

  const showFileError = (message: string) => {
    setFileError(message);
    if (fileErrorTimerRef.current !== null) {
      window.clearTimeout(fileErrorTimerRef.current);
    }
    fileErrorTimerRef.current = window.setTimeout(() => {
      setFileError(null);
      fileErrorTimerRef.current = null;
    }, 2500);
  };

  const handleSubmit = () => {
    if (isBusy) return;

    const nextTitle = title.trim();
    if (!nextTitle) {
      setHasError(true);
      window.setTimeout(() => setHasError(false), 1500);
      return;
    }

    if (!isFolder) {
      if (!attachedFile) {
        showFileError("Добавьте аудио или видео файл");
        return;
      }
      if (!isAudioOrVideoFile(attachedFile)) {
        showFileError("Можно прикрепить только аудио или видео");
        return;
      }
    }

    const coverUrl = isFolder
      ? coverSelection === null
        ? pickRandomFolderCover()
        : FOLDER_COVERS[coverSelection]
      : undefined;

    const payload: CreateItemSubmitPayload = {
      title: nextTitle,
      subtitle,
      tag: isFolder ? "Заметка" : PROTOCOL_TO_TAG[protocolType],
      coverUrl,
      file: isFolder ? undefined : attachedFile ?? undefined,
    };

    if (isFolder) {
      void Promise.resolve(onSubmit(payload));
      return;
    }

    setIsSubmitting(true);
    setUploadPercent(0);
    setUploadPhase("uploading");

    void Promise.resolve(
      onSubmit(payload, {
        onUploadProgress: (percent) => {
          setUploadPercent(percent);
          if (percent >= 100) {
            setUploadPhase("processing");
          }
        },
      }),
    )
      .then(() => {
        setUploadPhase("idle");
        setIsSubmitting(false);
      })
      .catch(() => {
        setUploadPhase("idle");
        setUploadPercent(0);
        setIsSubmitting(false);
      });
  };

  const handleClose = () => {
    if (isBusy) return;
    onClose();
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} Б`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  };

  const toggleTemplateOption = (id: string) => {
    setTemplateSettings((current) => ({
      ...current,
      [id]: !current[id],
    }));
  };

  const acceptFile = (file: File | undefined) => {
    if (!file) return;
    if (!isAudioOrVideoFile(file)) {
      setAttachedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      showFileError("Можно прикрепить только аудио или видео");
      return;
    }
    if (file.size > maxUploadBytes) {
      setAttachedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      showFileError(`Файл слишком большой (макс. ${maxUploadLabel})`);
      return;
    }
    setFileError(null);
    setAttachedFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDropActive(false);
    acceptFile(event.dataTransfer.files[0]);
  };

  if (isFolder) {
    return (
      <Modal open={open} onClose={handleClose} panelClassName="max-w-md">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <Icon name="create_new_folder" className="text-xl" />
          </div>
          <h3 className="text-lg font-semibold text-gray-800">
            Создать новую папку
          </h3>
        </div>

        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
        >
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Название папки"
            autoComplete="off"
            className={`w-full rounded-xl border bg-gray-50 px-4 py-3 text-sm transition-all focus:outline-none focus:ring-2 ${
              hasError
                ? "border-red-500 ring-2 ring-red-500/20"
                : "border-gray-200 focus:border-blue-500 focus:ring-blue-500/20"
            }`}
          />
          <input
            type="text"
            value={subtitle}
            onChange={(event) => setSubtitle(event.target.value)}
            placeholder="Подзаголовок (необязательно)"
            autoComplete="off"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm transition-all focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />

          <fieldset className="space-y-2.5 pt-1">
            <legend className="flex w-full items-center justify-between text-[12px] font-medium text-gray-700">
              <span>Обложка</span>
              <span className="font-normal text-gray-400">
                {coverSelection === null
                  ? "Случайно"
                  : `Вариант ${coverSelection + 1}`}
              </span>
            </legend>

            <div
              className="grid grid-cols-4 gap-2 sm:grid-cols-5"
              role="radiogroup"
              aria-label="Выбор обложки папки"
            >
              <button
                type="button"
                role="radio"
                aria-checked={coverSelection === null}
                onClick={() => setCoverSelection(null)}
                className={`group relative aspect-square overflow-hidden rounded-xl border-2 transition-all duration-200 ease-gemini focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                  coverSelection === null
                    ? "border-blue-600 shadow-md shadow-blue-600/20"
                    : "border-transparent hover:border-gray-200"
                }`}
              >
                <span className="absolute inset-0 grid grid-cols-2 grid-rows-2" aria-hidden="true">
                  {FOLDER_COVERS.slice(0, 4).map((url) => (
                    <span
                      key={url}
                      className="bg-cover bg-center"
                      style={{ backgroundImage: `url('${url}')` }}
                    />
                  ))}
                </span>
                <span
                  className="absolute inset-0 bg-black/45 transition-colors group-hover:bg-black/35"
                  aria-hidden="true"
                />
                <span className="relative z-10 flex h-full flex-col items-center justify-center gap-1 text-white">
                  <Icon name="shuffle" className="text-[18px]" />
                  <span className="text-[9px] font-bold tracking-wide">
                    Случайно
                  </span>
                </span>
                {coverSelection === null ? (
                  <span className="absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm">
                    <svg
                      viewBox="0 0 12 12"
                      className="h-2.5 w-2.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path
                        d="M2 6.5L4.5 9L10 3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                ) : null}
              </button>

              {FOLDER_COVERS.map((coverUrl, index) => {
                const isSelected = coverSelection === index;
                return (
                  <button
                    key={coverUrl}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`Обложка ${index + 1}`}
                    onClick={() => setCoverSelection(index)}
                    className={`group relative aspect-square overflow-hidden rounded-xl border-2 bg-cover bg-center transition-all duration-200 ease-gemini focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                      isSelected
                        ? "border-blue-600 shadow-md shadow-blue-600/20"
                        : "border-transparent hover:border-gray-200"
                    }`}
                    style={{ backgroundImage: `url('${coverUrl}')` }}
                  >
                    <span
                      className={`absolute inset-0 transition-colors ${
                        isSelected
                          ? "bg-black/10"
                          : "bg-black/0 group-hover:bg-black/10"
                      }`}
                      aria-hidden="true"
                    />
                    {isSelected ? (
                      <span className="absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm">
                        <svg
                          viewBox="0 0 12 12"
                          className="h-2.5 w-2.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <path
                            d="M2 6.5L4.5 9L10 3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex items-center justify-end gap-3 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-blue-700"
            >
              Создать
            </button>
          </div>
        </form>
      </Modal>
    );
  }

  const progressLabel =
    uploadPhase === "processing"
      ? "Файл загружен, создаём протокол…"
      : uploadPhase === "uploading"
        ? `Загрузка файла… ${uploadPercent}%`
        : null;

  return (
    <Modal open={open} onClose={handleClose} panelClassName="max-w-md">
      <h3 className="mb-5 text-lg font-semibold text-gray-800">
        Добавить новую запись
        {folderTitle && !folderOptions?.length ? (
          <span className="mt-0.5 block text-sm font-normal text-gray-500">
            в «{folderTitle}»
          </span>
        ) : null}
      </h3>

      <form
        className="space-y-4"
        aria-busy={isBusy}
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        {folderOptions && folderOptions.length > 0 && onFolderChange ? (
          <label className="block space-y-1.5">
            <span className="text-[12px] font-medium text-gray-700">
              Папка компании
            </span>
            <div className="relative">
              <select
                value={selectedFolderId ?? ""}
                onChange={(event) => onFolderChange(event.target.value)}
                disabled={isBusy}
                className="w-full appearance-none rounded-xl border border-gray-200 bg-white px-4 py-2.5 pr-10 text-sm transition-all focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
              >
                {folderOptions.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.title}
                  </option>
                ))}
              </select>
              <Icon
                name="chevron_right"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[14px] text-gray-400"
              />
            </div>
          </label>
        ) : null}

        <label className="block space-y-1.5">
          <span className="text-[12px] font-medium text-gray-700">
            Название встречи
          </span>
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Введите название встречи"
            autoComplete="off"
            disabled={isBusy}
            className={`w-full rounded-xl border bg-white px-4 py-2.5 text-sm transition-all focus:outline-none focus:ring-2 disabled:opacity-60 ${
              hasError
                ? "border-red-500 ring-2 ring-red-500/20"
                : "border-gray-200 focus:border-blue-500 focus:ring-blue-500/20"
            }`}
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-[12px] font-medium text-gray-700">
            Тип протокола
          </span>
          <div className="relative">
            <select
              value={protocolType}
              onChange={(event) =>
                setProtocolType(event.target.value as ProtocolType)
              }
              disabled={isBusy}
              className="w-full appearance-none rounded-xl border border-gray-200 bg-white px-4 py-2.5 pr-10 text-sm transition-all focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
            >
              {PROTOCOL_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <Icon
              name="chevron_right"
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[14px] text-gray-400"
            />
          </div>
        </label>

        <div>
          <button
            type="button"
            onClick={() => setIsTemplateOpen((current) => !current)}
            aria-expanded={isTemplateOpen}
            className="flex w-full items-center gap-1.5 text-left text-[12px] font-medium text-blue-600 transition-colors hover:text-blue-700"
          >
            <Icon
              name="chevron_right"
              className={`text-[12px] transition-transform duration-200 ease-gemini ${
                isTemplateOpen ? "rotate-90" : ""
              }`}
            />
            Расширенные настройки шаблона
          </button>

          <div
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-gemini ${
              isTemplateOpen
                ? "mt-2.5 grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <ul className="space-y-2 overflow-hidden">
              {TEMPLATE_OPTIONS.map((option) => {
                const checked = templateSettings[option.id];
                return (
                  <li key={option.id}>
                    <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-gray-700">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTemplateOption(option.id)}
                        className="peer sr-only"
                      />
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                          checked
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-gray-300 bg-white"
                        }`}
                        aria-hidden="true"
                      >
                        {checked ? (
                          <svg
                            viewBox="0 0 12 12"
                            className="h-2.5 w-2.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <path
                              d="M2 6.5L4.5 9L10 3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        ) : null}
                      </span>
                      {option.label}
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[12px] font-medium text-gray-700">
            Аудио или видео{" "}
            <span className="font-normal text-gray-400">(обязательно)</span>
          </span>
          <div className="relative">
            <input
              ref={fileInputRef}
              type="file"
              accept={MEDIA_ACCEPT}
              disabled={isBusy}
              className="absolute inset-0 z-10 cursor-pointer opacity-0 disabled:cursor-not-allowed"
              aria-label="Выберите аудио или видео"
              onChange={(event) => {
                acceptFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <div
              role="presentation"
              onDragOver={(event) => {
                if (isBusy) return;
                event.preventDefault();
                setIsDropActive(true);
              }}
              onDragEnter={(event) => {
                if (isBusy) return;
                event.preventDefault();
                setIsDropActive(true);
              }}
              onDragLeave={() => setIsDropActive(false)}
              onDrop={(event) => {
                if (isBusy) {
                  event.preventDefault();
                  return;
                }
                handleDrop(event);
              }}
              className={`flex w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
                fileError
                  ? "border-red-400 bg-red-50/60"
                  : isDropActive
                    ? "border-blue-500 bg-blue-50"
                    : attachedFile
                      ? "border-blue-300 bg-blue-50/40"
                      : "border-gray-300 bg-gray-50/50 hover:border-gray-400 hover:bg-gray-50"
              }`}
            >
              <Icon
                name={
                  uploadPhase === "processing"
                    ? "progress_activity"
                    : attachedFile
                      ? "check_circle"
                      : "note_add"
                }
                className={`text-xl ${
                  uploadPhase === "processing" ? "animate-spin " : ""
                }${
                  fileError
                    ? "text-red-500"
                    : isDropActive || attachedFile || isBusy
                      ? "text-blue-600"
                      : "text-gray-400"
                }`}
              />
              <span
                className={`text-[12px] ${
                  fileError
                    ? "text-red-600"
                    : attachedFile
                      ? "font-medium text-gray-700"
                      : "text-gray-500"
                }`}
              >
                {fileError
                  ? fileError
                  : attachedFile
                    ? attachedFile.name
                    : `Выберите аудио или видео либо перетащите сюда (до ${maxUploadLabel})`}
              </span>
              {attachedFile && !fileError ? (
                <span className="text-[11px] text-gray-400">
                  {formatFileSize(attachedFile.size)}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {progressLabel ? (
          <div
            className="space-y-2 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-3"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center justify-between gap-3 text-[12px]">
              <span className="font-medium text-blue-800">{progressLabel}</span>
              {uploadPhase === "uploading" ? (
                <span className="tabular-nums text-blue-600">
                  {uploadPercent}%
                </span>
              ) : null}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-blue-100">
              <div
                className={`h-full rounded-full bg-blue-600 transition-[width] duration-200 ease-out ${
                  uploadPhase === "processing" ? "animate-pulse" : ""
                }`}
                style={{
                  width:
                    uploadPhase === "processing"
                      ? "100%"
                      : `${Math.max(uploadPercent, 2)}%`,
                }}
              />
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={handleClose}
            disabled={isBusy}
            className="rounded-xl px-5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={!attachedFile || isBusy}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-600/40 disabled:shadow-none"
          >
            {isBusy ? "Создание…" : "Создать протокол"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
