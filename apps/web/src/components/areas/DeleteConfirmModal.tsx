import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface DeleteConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Удалить",
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  return (
    <Modal open={open} onClose={onClose}>
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-500">
        <Icon name="warning" filled className="text-2xl" />
      </div>

      <h3 className="mb-2 text-lg font-semibold text-gray-800">{title}</h3>
      <p className="mb-6 text-sm leading-relaxed text-gray-500">{description}</p>

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl px-5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100"
        >
          Отмена
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-xl bg-red-500 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-red-500/20 transition-colors hover:bg-red-600"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
