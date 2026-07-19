import { useEffect, useState } from "react";
import type { Document, DocumentTag } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface AddFromHomeModalProps {
  open: boolean;
  folderTitle: string;
  rootDocuments: Document[];
  onClose: () => void;
  onConfirm: (documentIds: string[]) => void;
}

const TAG_ICON: Record<DocumentTag, string> = {
  Протокол: "note_add",
  Документация: "note_add",
  Схема: "grid_view",
  Заметка: "note_add",
  Отчёт: "note_add",
};

const TAG_STYLE: Record<DocumentTag, string> = {
  Протокол: "bg-blue-50 text-blue-700",
  Документация: "bg-violet-50 text-violet-700",
  Схема: "bg-emerald-50 text-emerald-700",
  Заметка: "bg-amber-50 text-amber-700",
  Отчёт: "bg-slate-100 text-slate-700",
};

export function AddFromHomeModal({
  open,
  folderTitle,
  rootDocuments,
  onClose,
  onConfirm,
}: AddFromHomeModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setSelectedIds([]);
  }, [open]);

  const toggleId = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  };

  const handleConfirm = () => {
    if (selectedIds.length === 0) return;
    onConfirm(selectedIds);
  };

  return (
    <Modal open={open} onClose={onClose} panelClassName="max-w-md">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Icon name="note_add" className="text-xl" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-gray-800">Добавить файл</h3>
          <p className="mt-0.5 text-sm text-gray-500">
            Выберите файлы с главной для «{folderTitle}»
          </p>
        </div>
      </div>

      {rootDocuments.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center">
          <Icon name="home" className="text-2xl text-gray-300" />
          <p className="text-[13px] text-gray-500">На главной пока нет файлов</p>
        </div>
      ) : (
        <ul className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
          {rootDocuments.map((doc) => {
            const checked = selectedIds.includes(doc.id);
            return (
              <li key={doc.id}>
                <label
                  className={`group flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-all ${
                    checked
                      ? "border-blue-300 bg-blue-50/80 shadow-sm shadow-blue-500/10"
                      : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleId(doc.id)}
                    className="sr-only"
                  />

                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                      checked
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-gray-300 bg-white group-hover:border-gray-400"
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

                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                      checked
                        ? "border-blue-200 bg-white text-blue-600"
                        : "border-black/10 bg-gray-50 text-gray-600"
                    }`}
                  >
                    <Icon name={TAG_ICON[doc.tag]} className="text-[18px]" />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-gray-800">
                      {doc.title}
                    </span>
                    <span className="mt-1 flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${TAG_STYLE[doc.tag]}`}
                      >
                        {doc.tag}
                      </span>
                      <span className="text-[11px] text-gray-400">
                        {doc.dateLabel}
                      </span>
                    </span>
                  </span>

                  <Icon
                    name="north_east"
                    className={`shrink-0 text-[14px] transition-colors ${
                      checked ? "text-blue-500" : "text-gray-300 group-hover:text-gray-400"
                    }`}
                  />
                </label>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-5 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl px-5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100"
        >
          Отмена
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={selectedIds.length === 0}
          className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Добавить
          {selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
        </button>
      </div>
    </Modal>
  );
}
