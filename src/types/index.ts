export type NavItem = "areas" | "folders" | "calendar" | "search" | "profile";

export type DocumentTag =
  | "Протокол"
  | "Документация"
  | "Схема"
  | "Заметка"
  | "Отчёт";

/** Соцсети и сервисы входа, доступные в РФ */
export type LinkedProvider =
  | "telegram"
  | "vk"
  | "yandex"
  | "mailru"
  | "max";

export interface LinkedAccount {
  id: string;
  provider: LinkedProvider;
  /** Отображаемый логин / @username / email */
  handle: string;
}

export interface User {
  name: string;
  fullName: string;
  email: string;
  login: string;
  plan: string;
  avatarUrl: string;
  linkedAccounts: LinkedAccount[];
}

export interface AreaPreviewDoc {
  title: string;
  hasLines?: boolean;
}

export interface Area {
  id: string;
  title: string;
  subtitle: string;
  fileCount: number;
  previewDocs: AreaPreviewDoc[];
  /** URL обложки папки (public/folder-covers/…) */
  coverUrl: string;
}

export interface Document {
  id: string;
  dateLabel: string;
  title: string;
  tag: DocumentTag;
  areaId?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  time: string;
  status: string;
  date: number;
}

export interface StorageStats {
  usedGb: number;
  totalGb: number;
  hours: number;
  objects: number;
}

export interface Breadcrumb {
  parent: string;
  current: string;
}
