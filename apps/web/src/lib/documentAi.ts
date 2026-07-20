import type { Document } from "../types";

export interface DocumentAiResult {
  reply: string;
  /** Обновлённый Markdown-отчёт для одного файла */
  updatedReport?: { documentId: string; reportMarkdown: string };
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function findDocumentByTitle(
  documents: Document[],
  query: string,
): Document | null {
  const q = normalize(query);
  if (!q) return null;

  const exact = documents.find((doc) => normalize(doc.title) === q);
  if (exact) return exact;

  const partial = documents.filter((doc) =>
    normalize(doc.title).includes(q),
  );
  if (partial.length === 1) return partial[0];

  const words = q.split(" ").filter(Boolean);
  const scored = documents
    .map((doc) => {
      const title = normalize(doc.title);
      const hits = words.filter((word) => title.includes(word)).length;
      return { doc, hits };
    })
    .filter((item) => item.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  return scored[0]?.doc ?? null;
}

function excerpt(text: string, max = 420): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).trim()}…`;
}

function listFilesReply(documents: Document[]): string {
  if (documents.length === 0) {
    return "В этой папке пока нет файлов с отчётом или транскрибацией.";
  }

  const lines = documents.map(
    (doc) => `- **${doc.title}** · ${doc.tag} · ${doc.dateLabel}`,
  );
  return [`### Файлы в контексте (${documents.length})`, "", ...lines].join(
    "\n",
  );
}

function summaryReply(doc: Document): string {
  const report = doc.reportMarkdown?.trim();
  if (!report) {
    return `У «${doc.title}» ещё нет отчёта.`;
  }

  const headings = [...report.matchAll(/^#{1,3}\s+(.+)$/gm)].map(
    (match) => match[1].trim(),
  );

  const body = report
    .replace(/^#{1,3}\s+.+$/gm, "")
    .replace(/^>\s?.+$/gm, "")
    .replace(/^\|.+$/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/^\d+\.\s+/gm, "")
    .replace(/\n{2,}/g, "\n")
    .trim();

  const lines = [
    `### Кратко по «${doc.title}»`,
    "",
    excerpt(body || report, 360),
  ];

  if (headings.length > 0) {
    lines.push("", "**Структура**", "");
    for (const heading of headings.slice(0, 8)) {
      lines.push(`- ${heading}`);
    }
  }

  return lines.join("\n");
}

function transcriptReply(doc: Document, query?: string): string {
  const text = doc.transcription?.trim();
  if (!text) {
    return `У «${doc.title}» нет транскрибации.`;
  }

  if (!query) {
    return [
      `### Фрагмент транскрибации`,
      "",
      `**«${doc.title}»**`,
      "",
      `> ${excerpt(text, 500)}`,
    ].join("\n");
  }

  const lower = text.toLowerCase();
  const needle = query.toLowerCase();
  const index = lower.indexOf(needle);
  if (index < 0) {
    return `В транскрибации «${doc.title}» не нашёл «${query}».`;
  }

  const start = Math.max(0, index - 80);
  const end = Math.min(text.length, index + needle.length + 160);
  const snippet = text.slice(start, end).trim();
  return [
    `### Найдено в записи`,
    "",
    `Файл: **«${doc.title}»** · запрос: _${query}_`,
    "",
    `> …${snippet}…`,
  ].join("\n");
}

function helpReply(scope: "file" | "folder"): string {
  if (scope === "file") {
    return [
      "Я работаю только с этим файлом: отчётом и транскрибацией.",
      "",
      "Можно спросить:",
      "• «кратко» / «резюме» — сжатое содержание отчёта",
      "• «транскрибация» — фрагмент записи",
      "• «найди в записи …» — поиск по транскрибации",
      "• «добавь в отчёт: …» — дописать пункт в Markdown",
    ].join("\n");
  }

  return [
    "Я вижу все файлы папки: их отчёты и транскрибации.",
    "",
    "Можно спросить:",
    "• «какие файлы?» — список",
    "• «кратко про Roadmap…» — резюме конкретного файла",
    "• «найди в записи …» — поиск по транскрибациям",
    "• «добавь в отчёт …: текст» — правка отчёта файла",
  ].join("\n");
}

function resolveTargetDocument(
  message: string,
  documents: Document[],
  scope: "file" | "folder",
): Document | null {
  if (scope === "file") return documents[0] ?? null;

  const about = message.match(
    /(?:про|по|файл(?:у|а)?|отч[её]т(?:у|а)?)\s+[«"]?([^»"]+)[»"]?/i,
  );
  if (about?.[1]) {
    const found = findDocumentByTitle(documents, about[1]);
    if (found) return found;
  }

  for (const doc of documents) {
    if (normalize(message).includes(normalize(doc.title))) {
      return doc;
    }
  }

  return documents.length === 1 ? documents[0] : null;
}

/**
 * Локальный NLU-ассистент по отчётам и транскрибациям документов.
 */
export function processDocumentAiMessage(
  message: string,
  documents: Document[],
  scope: "file" | "folder",
): DocumentAiResult {
  const text = message.trim();
  const lower = normalize(text);

  if (!text) {
    return { reply: "Напишите вопрос по файлу или папке." };
  }

  if (
    /помоги|что умеешь|как пользоваться|help/.test(lower) ||
    lower === "?"
  ) {
    return { reply: helpReply(scope) };
  }

  if (
    /какие файлы|список файл|что в папке|файлы папки|перечисли/.test(lower)
  ) {
    return { reply: listFilesReply(documents) };
  }

  if (/добавь в отч[её]т|допиши в отч[её]т|внеси в отч[её]т/.test(lower)) {
    const target = resolveTargetDocument(text, documents, scope);
    if (!target) {
      return {
        reply:
          "Уточните файл, например: «добавь в отчёт Roadmap: согласовать демо».",
      };
    }

    const payloadMatch = text.match(
      /(?:добавь|допиши|внеси)\s+в\s+отч[её]т(?:\s+[«"]?[^»":]+[»"]?)?\s*[:\-—]\s*(.+)$/i,
    );
    const addition = payloadMatch?.[1]?.trim();
    if (!addition) {
      return {
        reply: `Что именно добавить в отчёт «${target.title}»? Напишите после двоеточия.`,
      };
    }

    const base =
      target.reportMarkdown?.trim() ||
      `# ${target.title}\n\n## Заметки\n`;
    const nextReport = `${base.replace(/\s*$/, "")}\n\n- ${addition}\n`;

    return {
      reply: `Добавил пункт в отчёт «${target.title}».`,
      updatedReport: {
        documentId: target.id,
        reportMarkdown: nextReport,
      },
    };
  }

  if (/транскриб|запись|стенограмм/.test(lower)) {
    const target = resolveTargetDocument(text, documents, scope);
    if (!target) {
      return {
        reply: "Уточните файл, чью транскрибацию показать.",
      };
    }

    const searchMatch = text.match(
      /(?:найди|найти|ищи|поиск|где)\s+(?:в\s+)?(?:записи|транскриб\w*)?\s*[«":]?\s*(.+)$/i,
    );
    const query = searchMatch?.[1]?.replace(/[»"]/g, "").trim();
    return { reply: transcriptReply(target, query) };
  }

  if (/найди|найти|ищи|поиск|где упомина/.test(lower)) {
    const queryMatch = text.match(
      /(?:найди|найти|ищи|поиск|где)\s+(?:упоминани[ея]\s+)?[«"]?([^»"]+)[»"]?/i,
    );
    const query = queryMatch?.[1]?.trim();
    if (!query) {
      return { reply: "Что искать? Например: «найди демо»." };
    }

    if (scope === "file") {
      const doc = documents[0];
      if (!doc) return { reply: "Файл не выбран." };
      return { reply: transcriptReply(doc, query) };
    }

    const hits = documents
      .map((doc) => {
        const hay = `${doc.reportMarkdown ?? ""}\n${doc.transcription ?? ""}`;
        return hay.toLowerCase().includes(query.toLowerCase()) ? doc : null;
      })
      .filter((doc): doc is Document => Boolean(doc));

    if (hits.length === 0) {
      return { reply: `Не нашёл «${query}» в файлах папки.` };
    }

    if (hits.length === 1) {
      return { reply: transcriptReply(hits[0], query) };
    }

    return {
      reply: [
        `«${query}» встречается в ${hits.length} файлах:`,
        ...hits.map((doc) => `• «${doc.title}»`),
        "",
        "Уточните файл, чтобы показать фрагмент.",
      ].join("\n"),
    };
  }

  if (/кратко|резюме|саммари|о ч[её]м|суммируй|перескажи/.test(lower)) {
    const target = resolveTargetDocument(text, documents, scope);
    if (!target) {
      if (scope === "folder") {
        const previews = documents.slice(0, 4).map((doc) => {
          const first =
            doc.reportMarkdown
              ?.split("\n")
              .map((line) => line.trim())
              .find((line) => line && !line.startsWith("#") && !line.startsWith(">")) ??
            doc.title;
          return `• «${doc.title}»: ${excerpt(first, 90)}`;
        });
        return {
          reply: [
            `В папке ${documents.length} файл(ов). Кратко:`,
            ...previews,
            documents.length > 4 ? "…" : "",
            "",
            "Могу подробнее по конкретному файлу.",
          ]
            .filter(Boolean)
            .join("\n"),
        };
      }
      return { reply: "Нет файла для резюме." };
    }
    return { reply: summaryReply(target) };
  }

  const target = resolveTargetDocument(text, documents, scope);
  if (target) {
    return {
      reply: [
        summaryReply(target),
        "",
        "Могу показать транскрибацию или найти фрагмент в записи.",
      ].join("\n"),
    };
  }

  return {
    reply:
      scope === "folder"
        ? "Не понял запрос. Спросите «какие файлы?», «кратко» или «найди в записи …»."
        : "Не понял запрос. Спросите «кратко», «транскрибация» или «найди в записи …».",
  };
}
