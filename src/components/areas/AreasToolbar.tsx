import { Icon } from "../ui/Icon";

interface AreasToolbarProps {
  selectedArea: { title: string } | null;
  onCreateFolder: () => void;
  onAddFile: () => void;
  onAddFromHome?: () => void;
  onDeleteFolder: () => void;
  onClearSelection: () => void;
}

export function AreasToolbar({
  selectedArea,
  onCreateFolder,
  onAddFile,
  onAddFromHome,
  onDeleteFolder,
  onClearSelection,
}: AreasToolbarProps) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-end gap-1.5">
      {selectedArea && (
        <button
          type="button"
          onClick={onClearSelection}
          className="mr-auto flex h-8 items-center gap-1.5 rounded-full border border-border-muted bg-white px-2.5 transition-colors hover:bg-surface-container"
          aria-label="На главную"
          title="На главную"
        >
          <Icon name="arrow_back" className="text-[16px]" />
          <span className="text-[10px] font-bold">Главная</span>
        </button>
      )}

      <button
        type="button"
        onClick={onCreateFolder}
        className="flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-[10px] font-bold text-on-primary transition-opacity hover:opacity-90"
      >
        <Icon name="create_new_folder" className="text-[14px]" />
        Папка
      </button>

      {selectedArea && onAddFromHome && (
        <button
          type="button"
          onClick={onAddFromHome}
          title={`Добавить файл с главной в «${selectedArea.title}»`}
          className="flex items-center gap-1 rounded-full border border-border-muted bg-white px-3 py-1.5 text-[10px] font-bold transition-colors hover:bg-surface-container"
        >
          <Icon name="note_add" className="text-[14px]" />
          Добавить файл
        </button>
      )}

      <button
        type="button"
        onClick={onAddFile}
        title={
          selectedArea
            ? `Загрузить файл в «${selectedArea.title}»`
            : "Загрузить файл на главную"
        }
        className="flex items-center gap-1 rounded-full border border-border-muted bg-white px-3 py-1.5 text-[10px] font-bold transition-colors hover:bg-surface-container"
      >
        <Icon name="upload" className="text-[14px]" />
        Загрузить файл
      </button>

      {selectedArea && (
        <button
          type="button"
          onClick={onDeleteFolder}
          aria-label={`Удалить папку «${selectedArea.title}»`}
          title="Удалить папку"
          className="flex h-[29px] w-[29px] items-center justify-center rounded-full border border-error/20 bg-error-container/40 text-on-error-container transition-colors hover:bg-error-container/70"
        >
          <Icon name="delete" className="text-[14px]" />
        </button>
      )}
    </div>
  );
}
