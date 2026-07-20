import type {
  Area,
  Breadcrumb,
  CalendarEvent,
  CompanyFolder,
  CompanyMember,
  Document,
  NavItem,
  StorageStats,
  User,
} from "../types";
import { pickFolderCover } from "./folderCovers";

export const currentUser: User = {
  name: "А. Волков",
  fullName: "Тимофей Игоревич Макаренко",
  email: "timofej.makarenko@mail.ru",
  login: "cs99592",
  plan: "FREE",
  avatarUrl:
    "https://lh3.googleusercontent.com/aida-public/AB6AXuAM5fUtxM8HQWz2k1w8Oy3yBcPO7m9K4_rCGnHsy1T1wjmZsc3Oc8QelNanOI5ZqHV-zq41s3aAMjRXoyA89iXyCLjvI8_llSOtoy8DAWq9g29Qxm5-g1yVQmDJCEZX36Q76XamgCno4L6wIyj0iGVASmUZwSssEMGO3oECC50DUTML8fIH2VejgVErAIn7hj1Oh934ptA1HZmOdLyBoNWItYyo_cK_Rq8bXD3eME1QAnTeCA9ZFfdCKQ",
  linkedAccounts: [
    {
      id: "linked-telegram",
      provider: "telegram",
      handle: "@timofey_m",
    },
    {
      id: "linked-vk",
      provider: "vk",
      handle: "id99592001",
    },
  ],
};

export const navItems: { id: NavItem; label: string; icon: string }[] = [
  { id: "areas", label: "Рабочая область", icon: "grid_view" },
  { id: "calendar", label: "Календарь", icon: "calendar_today" },
  { id: "search", label: "История", icon: "history" },
  { id: "folders", label: "Компания", icon: "domain" },
];

export const breadcrumb: Breadcrumb = {
  parent: "РАБОЧАЯ ОБЛАСТЬ",
  current: "Все документы",
};

export const areas: Area[] = [
  {
    id: "sprint-records",
    title: "Sprint Records",
    subtitle: "3 участника",
    fileCount: 25,
    coverUrl: pickFolderCover(0),
    visibility: "shared",
    origin: "owned",
    memberCount: 3,
    members: [
      {
        id: "fm-sprint-owner",
        name: "Тимофей Макаренко",
        role: "owner",
        avatarUrl: currentUser.avatarUrl,
      },
      {
        id: "fm-sprint-1",
        name: "Игорь Соколов",
        role: "member",
      },
      {
        id: "fm-sprint-2",
        name: "Мария Орлова",
        role: "member",
      },
    ],
    previewDocs: [
      { title: "Черновик макета", hasLines: true },
      { title: "Интеграции ИИ", hasLines: false },
      { title: "Повседневные дела", hasLines: true },
    ],
  },
  {
    id: "neural-archive",
    title: "Neural Archive",
    subtitle: "2024-All",
    fileCount: 45,
    coverUrl: pickFolderCover(1),
    visibility: "private",
    origin: "owned",
    pinned: true,
    previewDocs: [
      { title: "Roadmap 2025", hasLines: true },
      { title: "Архитектура v1.2", hasLines: false },
      { title: "ТЗ v2", hasLines: true },
    ],
  },
  {
    id: "personal",
    title: "Personal",
    subtitle: "Личная",
    fileCount: 12,
    coverUrl: pickFolderCover(2),
    visibility: "private",
    origin: "owned",
    previewDocs: [
      { title: "Заметки", hasLines: true },
      { title: "Идеи", hasLines: false },
      { title: "Черновики", hasLines: true },
    ],
  },
  {
    id: "design-sync",
    title: "Design Sync",
    subtitle: "Анна К. · 4 участника",
    fileCount: 8,
    coverUrl: pickFolderCover(3),
    visibility: "shared",
    origin: "invited",
    ownerName: "Анна К.",
    memberCount: 4,
    members: [
      {
        id: "fm-design-owner",
        name: "Анна Кузнецова",
        role: "owner",
      },
      {
        id: "fm-design-you",
        name: "Тимофей Макаренко",
        role: "member",
        avatarUrl: currentUser.avatarUrl,
      },
      {
        id: "fm-design-2",
        name: "Игорь Соколов",
        role: "member",
      },
      {
        id: "fm-design-3",
        name: "Ольга Петрова",
        role: "member",
      },
    ],
    previewDocs: [
      { title: "Moodboard", hasLines: true },
      { title: "UI kit notes", hasLines: false },
      { title: "Review Q2", hasLines: true },
    ],
  },
];

export const companyName = "Neural Archive Ltd.";

export const companyMembers: CompanyMember[] = [
  { id: "cm-1", name: "Тимофей Макаренко", role: "admin", department: "Продукт" },
  { id: "cm-2", name: "Анна Кузнецова", role: "member", department: "Дизайн" },
  { id: "cm-3", name: "Игорь Соколов", role: "member", department: "Инженерия" },
  { id: "cm-4", name: "Мария Орлова", role: "viewer", department: "Аналитика" },
];

export const companyFolders: CompanyFolder[] = [
  {
    id: "cf-product",
    title: "Продукт",
    teamLabel: "Product",
    role: "admin",
    fileCount: 18,
    coverUrl: pickFolderCover(4),
  },
  {
    id: "cf-design",
    title: "Дизайн",
    teamLabel: "Design",
    role: "member",
    fileCount: 24,
    coverUrl: pickFolderCover(5),
  },
  {
    id: "cf-engineering",
    title: "Инженерия",
    teamLabel: "Engineering",
    role: "member",
    fileCount: 31,
    coverUrl: pickFolderCover(6),
  },
  {
    id: "cf-hr",
    title: "HR и онбординг",
    teamLabel: "People",
    role: "viewer",
    fileCount: 9,
    coverUrl: pickFolderCover(7),
  },
];

export const companyDocuments: Document[] = [
  {
    id: "cdoc-root-1",
    dateLabel: "20 Июл",
    title: "All-hands · заметки",
    tag: "Протокол",
    pinned: true,
  },
  {
    id: "cdoc-root-2",
    dateLabel: "16 Июл",
    title: "Политика доступа к архиву",
    tag: "Документация",
  },
  {
    id: "cdoc-1",
    dateLabel: "19 Июл",
    title: "Квартальный roadmap Product",
    tag: "Протокол",
    companyFolderId: "cf-product",
    pinned: true,
  },
  {
    id: "cdoc-2",
    dateLabel: "15 Июл",
    title: "Синк с продажами",
    tag: "Заметка",
    companyFolderId: "cf-product",
  },
  {
    id: "cdoc-3",
    dateLabel: "18 Июл",
    title: "Дизайн-система v2",
    tag: "Документация",
    companyFolderId: "cf-design",
  },
  {
    id: "cdoc-4",
    dateLabel: "12 Июл",
    title: "Critique лендинга",
    tag: "Протокол",
    companyFolderId: "cf-design",
  },
  {
    id: "cdoc-5",
    dateLabel: "17 Июл",
    title: "Архитектура API gateway",
    tag: "Схема",
    companyFolderId: "cf-engineering",
  },
  {
    id: "cdoc-6",
    dateLabel: "11 Июл",
    title: "Инцидент · latency",
    tag: "Отчёт",
    companyFolderId: "cf-engineering",
    pinned: true,
  },
  {
    id: "cdoc-7",
    dateLabel: "10 Июл",
    title: "Онбординг июля",
    tag: "Заметка",
    companyFolderId: "cf-hr",
  },
  {
    id: "cdoc-8",
    dateLabel: "08 Июл",
    title: "Политика отпусков",
    tag: "Документация",
    companyFolderId: "cf-hr",
  },
];

export const documents: Document[] = [
  {
    id: "doc-root-1",
    dateLabel: "18 Июл",
    title: "Бриф на дизайн",
    tag: "Заметка",
    pinned: true,
  },
  {
    id: "doc-root-2",
    dateLabel: "17 Июл",
    title: "Идеи для спринта",
    tag: "Заметка",
  },
  {
    id: "doc-1",
    dateLabel: "24 Окт",
    title: "Roadmap проекта 2025",
    tag: "Протокол",
    areaId: "sprint-records",
  },
  {
    id: "doc-2",
    dateLabel: "23 Окт",
    title: "Встреча по состоянию проекта",
    tag: "Протокол",
    areaId: "sprint-records",
  },
  {
    id: "doc-3",
    dateLabel: "20 Окт",
    title: "Техническое задание v2",
    tag: "Документация",
    areaId: "neural-archive",
  },
  {
    id: "doc-4",
    dateLabel: "18 Окт",
    title: "Архитектура v1.2",
    tag: "Схема",
    areaId: "neural-archive",
  },
  {
    id: "doc-5",
    dateLabel: "15 Окт",
    title: "Еженедельный отчёт",
    tag: "Отчёт",
    areaId: "personal",
  },
  {
    id: "doc-6",
    dateLabel: "12 Окт",
    title: "Заметки по интеграции",
    tag: "Заметка",
    areaId: "personal",
  },
  {
    id: "doc-7",
    dateLabel: "10 Окт",
    title: "Синк по дизайну",
    tag: "Протокол",
    areaId: "design-sync",
  },
  {
    id: "doc-8",
    dateLabel: "08 Окт",
    title: "Референсы интерфейса",
    tag: "Заметка",
    areaId: "design-sync",
  },
];

export const calendarEvents: CalendarEvent[] = (() => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const key = (day: number) =>
    `${y}-${m}-${String(day).padStart(2, "0")}`;

  return [
    {
      id: "evt-1",
      title: "Sprint Review",
      time: "14:00",
      endTime: "15:00",
      status: "Активно",
      dateKey: key(6),
    },
    {
      id: "evt-2",
      title: "Sync с командой",
      time: "10:30",
      endTime: "11:00",
      status: "Запланировано",
      dateKey: key(4),
    },
    {
      id: "evt-3",
      title: "Design critique",
      time: "16:00",
      endTime: "17:00",
      status: "Запланировано",
      dateKey: key(9),
    },
    {
      id: "evt-4",
      title: "1:1 с менеджером",
      time: "11:00",
      endTime: "11:30",
      status: "Запланировано",
      dateKey: key(17),
    },
    {
      id: "evt-5",
      title: "Demo день",
      time: "15:30",
      endTime: "16:30",
      status: "Запланировано",
      dateKey: key(19),
    },
    {
      id: "evt-6",
      title: "Ретроспектива",
      time: "11:00",
      endTime: "12:00",
      status: "Запланировано",
      dateKey: key(19),
    },
    {
      id: "evt-7",
      title: "Планирование спринта",
      time: "17:00",
      endTime: "18:00",
      status: "Активно",
      dateKey: key(19),
    },
    {
      id: "evt-8",
      title: "Запись встречи · брифинг",
      time: "09:30",
      endTime: "10:15",
      status: "Завершено",
      dateKey: key(now.getDate()),
      description: "Автоматически добавлено из рабочей области",
    },
  ];
})();

export const storageStats: StorageStats = {
  usedGb: 128.4,
  totalGb: 200,
  hours: 1284,
  objects: 425,
};

export const companyStorageStats: StorageStats = {
  usedGb: 412.8,
  totalGb: 1024,
  hours: 8640,
  objects: 12840,
};

export const companyCalendarEvents: CalendarEvent[] = (() => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const key = (day: number) =>
    `${y}-${m}-${String(day).padStart(2, "0")}`;

  return [
    {
      id: "cevt-1",
      title: "All-hands",
      time: "11:00",
      endTime: "12:00",
      status: "Активно",
      dateKey: key(Math.min(now.getDate(), 28)),
      description: "Общий созвон компании",
    },
    {
      id: "cevt-2",
      title: "Board sync",
      time: "15:00",
      endTime: "16:00",
      status: "Запланировано",
      dateKey: key(8),
    },
    {
      id: "cevt-3",
      title: "Hiring loop · Design",
      time: "13:30",
      endTime: "14:30",
      status: "Запланировано",
      dateKey: key(14),
    },
    {
      id: "cevt-4",
      title: "Security review",
      time: "10:00",
      endTime: "11:00",
      status: "Запланировано",
      dateKey: key(21),
    },
    {
      id: "cevt-5",
      title: "OKR check-in",
      time: "16:30",
      endTime: "17:15",
      status: "Запланировано",
      dateKey: key(25),
    },
  ];
})();

export const promoCard = {
  badge: "V3 BETA",
  title: "Neural Summarizer",
  imageUrl:
    "https://lh3.googleusercontent.com/aida-public/AB6AXuDZDvTuz3jAXja_Oy-fTLlDk4XltAb1vqTfvRhLKsaJn22N6ArlbZzjM7dOUrn_dVgPWYdaUiFf_9q4OlWSG4A-eaQ-JHSVTS8CfZ7enGJzcznTlXL2N-CgmHgYLPQJ72T2rYohapiQ_p22DJ_RZrqD7zSQbGb1Jd6iibIdsLqXpxi306TExPAs3BzKNAa3OaYRE71hBZ4RpGQGZjtA-2xVOezCwFgl9ZFEV-ZU4rLQqxuOmicJjon9Ug",
};
