import type { ButtonHTMLAttributes } from "react";
import { YandexIdYaMarkArt } from "./YandexIdButtonArt";

interface YandexIdButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {}

/** Кнопка-иконка Яндекс ID. */
export function YandexIdButton({
  className = "",
  type = "button",
  ...props
}: YandexIdButtonProps) {
  return (
    <button
      type={type}
      className={`auth-oauth-icon-btn yandex-id-btn ${className}`.trim()}
      {...props}
    >
      <YandexIdYaMarkArt className="h-5 w-5" />
    </button>
  );
}
