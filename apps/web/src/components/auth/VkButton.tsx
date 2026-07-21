import type { ButtonHTMLAttributes } from "react";
import { VkLogo } from "./VkLogo";

interface VkButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {}

/** Кнопка-иконка VK. */
export function VkButton({
  className = "",
  type = "button",
  ...props
}: VkButtonProps) {
  return (
    <button
      type={type}
      className={`auth-oauth-icon-btn vk-id-btn ${className}`.trim()}
      {...props}
    >
      <VkLogo className="h-5 w-5 rounded-md" />
    </button>
  );
}
