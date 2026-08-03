export type NavItem =
  | "areas"
  | "folders"
  | "calendar"
  | "search"
  | "support"
  | "profile";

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
  givenName: string;
  surname: string;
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

export type FolderVisibility = "private" | "shared";

/** Для shared: владелец папки или приглашённый участник */
export type FolderOrigin = "owned" | "invited";

export type FolderMemberRole = "owner" | "member";

export interface FolderMember {
  id: string;
  name: string;
  role: FolderMemberRole;
  /** URL аватара; если нет — показываем инициалы */
  avatarUrl?: string;
}

export interface Area {
  id: string;
  title: string;
  /** Display caption (custom or derived: file count / shared / empty). */
  subtitle: string;
  /** Persisted custom caption from API; empty means use derived subtitle. */
  customSubtitle?: string;
  fileCount: number;
  previewDocs: AreaPreviewDoc[];
  /** URL обложки папки (public/folder-covers/…) */
  coverUrl: string;
  visibility: FolderVisibility;
  origin?: FolderOrigin;
  ownerName?: string;
  memberCount?: number;
  members?: FolderMember[];
  /** Закреплена в начале рабочей области */
  pinned?: boolean;
  /** Canonical workspace that owns the folder (may differ for invited folders) */
  workspaceId?: number;
}

export type CompanyRole = "admin" | "member" | "viewer";

export interface CompanyFolder {
  id: string;
  title: string;
  teamLabel?: string;
  role: CompanyRole;
  fileCount: number;
  coverUrl?: string;
}

export interface CompanyMember {
  id: string;
  name: string;
  role: CompanyRole;
  department?: string;
}

export interface Document {
  id: string;
  dateLabel: string;
  title: string;
  tag: DocumentTag;
  areaId?: string;
  /** Папка компании (корпоративный архив) */
  companyFolderId?: string;
  /** Закреплён в начале списка */
  pinned?: boolean;
  /** ISO created_at from API (for calendar day placement) */
  createdAt?: string;
  /** Отчёт в Markdown, сформированный ЛЛМ по транскрибации */
  reportMarkdown?: string;
  /** Сырая транскрибация записи / встречи */
  transcription?: string;
  /** Есть готовый отчёт (протокол) */
  hasReport?: boolean;
  /** Число файлов-ассетов */
  assetCount?: number;
  /** Статус пайплайна с API: draft|uploaded|processing|ready */
  apiStatus?: string;
  /** Canonical workspace that owns the document */
  workspaceId?: number;
}

export interface CalendarEvent {
  id: string;
  title: string;
  /** Время начала HH:mm */
  time: string;
  /** Время окончания HH:mm */
  endTime?: string;
  status: string;
  /** Дата события YYYY-MM-DD */
  dateKey: string;
  description?: string;
  /** Личный или корпоративный календарь */
  scope?: "personal" | "company";
}

/** Протокол/файл на день календаря (по documents.created_at). */
export interface CalendarDayRecord {
  id: string;
  documentId: string;
  title: string;
  dateKey: string;
  kind: "protocol" | "file" | "note";
  tag?: DocumentTag;
  areaId?: string;
}

export interface StorageStats {
  usedHours: number;
  limitHours: number;
  objects: number;
  /** Pre-formatted labels for display (e.g. "1.5", "30"). */
  usedHoursLabel: string;
  limitHoursLabel: string;
}

export interface Breadcrumb {
  parent: string;
  current: string;
}
