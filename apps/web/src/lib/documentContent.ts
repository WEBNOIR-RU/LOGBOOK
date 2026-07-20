import type { Document, DocumentTag } from "../types";

/**
 * Базовый Markdown-отчёт, имитирующий результат ЛЛМ по транскрибации.
 */
export function defaultReportMarkdown(title: string, tag: DocumentTag): string {
  return [
    `# ${title}`,
    "",
    `> Автоматический отчёт · тип: ${tag}`,
    "",
    "## Краткое резюме",
    "",
    `Встреча «${title}» разобрана по транскрибации. Ниже — ключевые решения,`,
    "действия и открытые вопросы.",
    "",
    "## Решения",
    "",
    "1. Зафиксировать текущий статус и владельцев задач.",
    "2. Согласовать следующий чекпоинт в течение недели.",
    "3. Обновить связанные материалы в архиве.",
    "",
    "## Действия",
    "",
    "| Владелец | Задача | Срок |",
    "| --- | --- | --- |",
    "| Команда | Уточнить детали из транскрибации | +3 дня |",
    "| Автор | Проверить отчёт и правки | Сегодня |",
    "",
    "## Открытые вопросы",
    "",
    "- Что ещё нужно уточнить по контексту встречи?",
    "- Есть ли блокеры, не отражённые в записи?",
    "",
  ].join("\n");
}

/**
 * Демо-транскрибация встречи для документа.
 */
export function defaultTranscription(title: string): string {
  return [
    `[00:00] Ведущий: Добрый день. Начинаем запись — «${title}».`,
    "[00:12] Участник 1: Коротко по статусу: основные пункты в работе,",
    "критичных блокеров нет.",
    "[00:48] Участник 2: Предлагаю зафиксировать решения прямо в отчёте,",
    "чтобы потом не искать по записи.",
    "[01:20] Ведущий: Ок. Тогда договорились: резюме, список действий",
    "и открытые вопросы — в Markdown-отчёте.",
    "[02:05] Участник 1: Ещё момент — сроки лучше проставить явно,",
    "иначе снова разъедемся.",
    "[02:40] Ведущий: Принято. Зафиксируем владельцев и дедлайны.",
    "[03:15] Участник 2: Если появятся правки — можно править отчёт",
    "и уточнять детали через чат по этой записи.",
    `[03:50] Ведущий: Отлично. На этом закрываем «${title}». Спасибо.`,
    "",
  ].join("\n");
}

/**
 * Гарантирует наличие отчёта и транскрибации у документа.
 */
export function ensureDocumentContent(document: Document): Document {
  const reportMarkdown =
    document.reportMarkdown?.trim() ||
    defaultReportMarkdown(document.title, document.tag);
  const transcription =
    document.transcription?.trim() || defaultTranscription(document.title);

  if (
    reportMarkdown === document.reportMarkdown &&
    transcription === document.transcription
  ) {
    return document;
  }

  return {
    ...document,
    reportMarkdown,
    transcription,
  };
}

export function ensureDocumentsContent(documents: Document[]): Document[] {
  return documents.map(ensureDocumentContent);
}
