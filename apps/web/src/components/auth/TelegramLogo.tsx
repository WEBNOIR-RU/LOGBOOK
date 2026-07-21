import telegramLogo from "../../assets/brands/telegram-logo.png";

interface TelegramLogoProps {
  className?: string;
  alt?: string;
}

/** Official Telegram brand mark for linked-account rows. */
export function TelegramLogo({
  className = "h-10 w-10",
  alt = "",
}: TelegramLogoProps) {
  return (
    <img
      src={telegramLogo}
      alt={alt}
      className={`shrink-0 object-contain ${className}`}
      draggable={false}
    />
  );
}
