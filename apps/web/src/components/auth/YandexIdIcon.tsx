import { YandexIdYaMarkArt } from "./YandexIdButtonArt";

interface YandexIdIconProps {
  className?: string;
}

/** Фирменный знак Яндекс ID для списков и привязок. */
export function YandexIdIcon({ className = "h-10 w-10" }: YandexIdIconProps) {
  return <YandexIdYaMarkArt className={className} />;
}
