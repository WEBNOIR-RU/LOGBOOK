import { useEffect, useId, useState } from "react";
import { FOLDER_COVERS } from "../../data/folderCovers";
import type { Area } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface EditFolderModalProps {
  open: boolean;
  area: Area | null;
  onClose: () => void;
  onSave: (payload: {
    title: string;
    subtitle: string;
    coverUrl: string;
  }) => void;
}

export function EditFolderModal({
  open,
  area,
  onClose,
  onSave,
}: EditFolderModalProps) {
  const titleId = useId();
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!open || !area) return;
    setTitle(area.title);
    setSubtitle(area.subtitle);
    setCoverUrl(area.coverUrl);
    setHasError(false);
  }, [open, area]);

  if (!area) return null;

  const handleSubmit = () => {
    const nextTitle = title.trim();
    if (!nextTitle) {
      setHasError(true);
      window.setTimeout(() => setHasError(false), 1500);
      return;
    }

    onSave({
      title: nextTitle,
      subtitle: subtitle.trim() || "Личная",
      coverUrl,
    });
  };

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} panelClassName="max-w-md">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Icon name="pencil" className="text-xl" />
        </div>
        <div className="min-w-0">
          <h3 id={titleId} className="text-lg font-semibold text-gray-800">
            Редактировать папку
          </h3>
          <p className="truncate text-[12px] text-gray-500">{area.title}</p>
        </div>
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
          <legend className="text-[12px] font-medium text-gray-700">Обложка</legend>
          <div
            className="grid grid-cols-4 gap-2 sm:grid-cols-5"
            role="radiogroup"
            aria-label="Выбор обложки папки"
          >
            {FOLDER_COVERS.map((url, index) => {
              const isSelected = coverUrl === url;
              return (
                <button
                  key={url}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`Обложка ${index + 1}`}
                  onClick={() => setCoverUrl(url)}
                  className={`group relative aspect-square overflow-hidden rounded-xl border-2 bg-cover bg-center transition-all duration-200 ease-gemini focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                    isSelected
                      ? "border-blue-600 shadow-md shadow-blue-600/20"
                      : "border-transparent hover:border-gray-200"
                  }`}
                  style={{ backgroundImage: `url('${url}')` }}
                >
                  {isSelected ? (
                    <span className="absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm">
                      <Icon name="check_circle" className="text-[10px]" />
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
            Сохранить
          </button>
        </div>
      </form>
    </Modal>
  );
}
