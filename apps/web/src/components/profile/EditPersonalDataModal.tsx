import { useEffect, useId, useState, type FormEvent } from "react";
import type { User } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface EditPersonalDataModalProps {
  open: boolean;
  user: User;
  saving?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (payload: { name: string; surname: string }) => void;
}

export function EditPersonalDataModal({
  open,
  user,
  saving = false,
  error = null,
  onClose,
  onSave,
}: EditPersonalDataModalProps) {
  const titleId = useId();
  const [name, setName] = useState(user.givenName);
  const [surname, setSurname] = useState(user.surname);

  useEffect(() => {
    if (!open) return;
    setName(user.givenName);
    setSurname(user.surname);
  }, [open, user.givenName, user.surname]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    const nextSurname = surname.trim();
    if (!nextName || !nextSurname) return;
    onSave({ name: nextName, surname: nextSurname });
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} panelClassName="max-w-md">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Icon name="person" className="text-xl" />
        </div>
        <div className="min-w-0">
          <h3 id={titleId} className="text-lg font-semibold text-gray-800">
            Личные данные
          </h3>
          <p className="text-[12px] text-gray-500">Имя и фамилия в профиле</p>
        </div>
      </div>

      <form className="space-y-3" onSubmit={handleSubmit}>
        <label className="block space-y-1.5">
          <span className="text-[12px] font-medium text-gray-700">Имя</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="given-name"
            required
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm transition-all focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-[12px] font-medium text-gray-700">Фамилия</span>
          <input
            type="text"
            value={surname}
            onChange={(event) => setSurname(event.target.value)}
            autoComplete="family-name"
            required
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm transition-all focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </label>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-full px-4 py-2 text-[12px] font-bold text-gray-600 transition-colors hover:bg-gray-100"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-blue-600 px-4 py-2 text-[12px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {saving ? "Сохранение…" : "Сохранить"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
