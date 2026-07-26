import { useCallback, useEffect, useId, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { getCroppedImageBlob } from "../../lib/cropImage";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface AvatarCropModalProps {
  open: boolean;
  saving?: boolean;
  error?: string | null;
  hasAvatar?: boolean;
  onClose: () => void;
  onSave: (blob: Blob) => void;
  onDelete?: () => void;
}

const ACCEPT_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
const MAX_BYTES = 5 * 1024 * 1024;

export function AvatarCropModal({
  open,
  saving = false,
  error = null,
  hasAvatar = false,
  onClose,
  onSave,
  onDelete,
}: AvatarCropModalProps) {
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const imageSrcRef = useRef<string | null>(null);
  const saveLockRef = useRef(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const revokeImageSrc = useCallback(() => {
    if (imageSrcRef.current) {
      URL.revokeObjectURL(imageSrcRef.current);
      imageSrcRef.current = null;
    }
    setImageSrc(null);
  }, []);

  useEffect(() => {
    if (!open) {
      revokeImageSrc();
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
      setLocalError(null);
      saveLockRef.current = false;
      if (inputRef.current) inputRef.current.value = "";
    }
  }, [open, revokeImageSrc]);

  useEffect(() => {
    if (!saving) saveLockRef.current = false;
  }, [saving]);

  useEffect(() => {
    return () => {
      if (imageSrcRef.current) {
        URL.revokeObjectURL(imageSrcRef.current);
        imageSrcRef.current = null;
      }
    };
  }, []);

  const onCropComplete = useCallback((_area: Area, pixels: Area) => {
    setCroppedAreaPixels(pixels);
  }, []);

  const handleFile = (file: File | undefined) => {
    setLocalError(null);
    if (!file) return;
    if (!ACCEPT_MIME.has(file.type)) {
      setLocalError("Выберите JPEG, PNG, WebP или GIF");
      return;
    }
    if (file.size > MAX_BYTES) {
      setLocalError("Файл больше 5 МБ");
      return;
    }
    if (imageSrcRef.current) {
      URL.revokeObjectURL(imageSrcRef.current);
    }
    const next = URL.createObjectURL(file);
    imageSrcRef.current = next;
    setImageSrc(next);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
  };

  const handleSave = async () => {
    if (!imageSrc || !croppedAreaPixels || saveLockRef.current || saving) return;
    saveLockRef.current = true;
    setLocalError(null);
    try {
      const blob = await getCroppedImageBlob(imageSrc, croppedAreaPixels);
      onSave(blob);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Не удалось обрезать фото",
      );
      saveLockRef.current = false;
    }
  };

  const handleDelete = () => {
    if (!onDelete || saveLockRef.current || saving) return;
    if (!window.confirm("Удалить фото профиля?")) return;
    saveLockRef.current = true;
    onDelete();
  };

  const displayError = localError || error;
  const canSave = Boolean(imageSrc && croppedAreaPixels) && !saving;

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      panelClassName="max-w-md"
    >
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Icon name="camera" className="text-xl" />
        </div>
        <div className="min-w-0">
          <h3 id={titleId} className="text-lg font-semibold text-gray-800">
            Фото профиля
          </h3>
          <p className="text-[12px] text-gray-500">
            Квадратный кроп; на сервере сохранится 256×256 WebP
          </p>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        tabIndex={-1}
        aria-label="Выбрать изображение профиля"
        className="sr-only"
        disabled={saving}
        onChange={(event) => handleFile(event.target.files?.[0])}
      />

      {!imageSrc ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={saving}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-4 py-10 text-sm text-gray-600 transition-colors hover:border-blue-400 hover:bg-blue-50/40 disabled:opacity-60"
        >
          <Icon name="camera" className="text-2xl text-gray-400" />
          Выбрать изображение
        </button>
      ) : (
        <div className="space-y-3">
          <div className="relative h-64 overflow-hidden rounded-2xl bg-gray-900">
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          </div>
          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-gray-700">Масштаб</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              disabled={saving}
              onChange={(event) => setZoom(Number(event.target.value))}
              className="w-full accent-blue-600 disabled:opacity-60"
            />
          </label>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={saving}
            className="text-[12px] font-semibold text-blue-600 hover:underline disabled:opacity-60"
          >
            Выбрать другое фото
          </button>
        </div>
      )}

      {displayError && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {displayError}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {hasAvatar && onDelete && !imageSrc && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={saving}
            className="mr-auto rounded-full px-4 py-2 text-[12px] font-bold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60"
          >
            Удалить фото
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="rounded-full px-4 py-2 text-[12px] font-bold text-gray-600 transition-colors hover:bg-gray-100"
        >
          Отмена
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={!canSave}
          className="rounded-full bg-blue-600 px-4 py-2 text-[12px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {saving ? "Сохранение…" : "Сохранить"}
        </button>
      </div>
    </Modal>
  );
}
