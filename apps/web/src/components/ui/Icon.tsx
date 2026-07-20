interface IconProps {
  name: string;
  className?: string;
  filled?: boolean;
}

/** Material Symbols → Bootstrap Icons */
const ICON_MAP: Record<string, string> = {
  auto_awesome: "stars",
  chevron_right: "chevron-right",
  chevron_left: "chevron-left",
  expand_more: "chevron-down",
  expand_less: "chevron-up",
  grid_view: "grid",
  domain: "building",
  calendar_today: "calendar3",
  history: "clock-history",
  search: "search",
  settings: "gear",
  delete: "trash",
  home: "house",
  north_east: "arrow-up-right",
  close: "x-lg",
  notifications: "bell",
  arrow_back: "arrow-left",
  create_new_folder: "folder-plus",
  note_add: "file-earmark-plus",
  upload: "upload",
  check_circle: "check-circle",
  warning: "exclamation-triangle",
  folder_open: "folder2-open",
  folder: "folder",
  box_arrow_right: "box-arrow-right",
  person: "person",
  person_badge: "person-vcard",
  camera: "camera",
  link: "link-45deg",
  shield: "shield-lock",
  people: "people",
  share: "share",
  person_add: "person-plus",
  support: "headset",
  help: "question-circle",
  quiz: "clipboard-check",
  star: "star",
  megaphone: "megaphone",
  newspaper: "newspaper",
  sparkles: "stars",
  pin: "pin-angle",
  pin_fill: "pin-angle-fill",
  speedometer: "speedometer2",
  add: "plus-lg",
  pencil: "pencil",
  envelope: "envelope",
  telegram: "telegram",
  google: "google",
  apple: "apple",
  chat: "chat-dots",
  shuffle: "shuffle",
};

const FILLED_MAP: Record<string, string> = {
  auto_awesome: "stars",
  home: "house-fill",
  check_circle: "check-circle-fill",
  warning: "exclamation-triangle-fill",
  notifications: "bell-fill",
};

export function Icon({ name, className = "", filled = false }: IconProps) {
  const biName =
    (filled ? FILLED_MAP[name] : undefined) ?? ICON_MAP[name] ?? name;

  return <i className={`bi bi-${biName} ${className}`} aria-hidden="true" />;
}
