/**
 * Узкий Markdown ↔ HTML для отчётов LOGBOOK (заголовки, списки, таблицы, цитаты).
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineToHtml(text: string): string {
  let result = escapeHtml(text);
  result = result.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  result = result.replace(/__(.+?)__/g, "<strong>$1</strong>");
  result = result.replace(/\*(.+?)\*/g, "<em>$1</em>");
  result = result.replace(/_(.+?)_/g, "<em>$1</em>");
  result = result.replace(/`(.+?)`/g, "<code>$1</code>");
  return result;
}

function inlineToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const inner = Array.from(el.childNodes).map(inlineToMarkdown).join("");

  if (tag === "strong" || tag === "b") return `**${inner}**`;
  if (tag === "em" || tag === "i") return `_${inner}_`;
  if (tag === "u") return inner;
  if (tag === "code") return `\`${inner}\``;
  if (tag === "a") {
    const href = el.getAttribute("href");
    return href ? `[${inner}](${href})` : inner;
  }
  if (tag === "br") return "\n";
  return inner;
}

/**
 * Преобразует Markdown-отчёт в HTML для визуального редактора и превью.
 */
export function markdownToReportHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("|") && trimmed.includes("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const rowLine = lines[i].trim();
        if (/^\|?\s*:?-{3,}/.test(rowLine.replace(/\|/g, ""))) {
          i += 1;
          continue;
        }
        const cells = rowLine
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((cell) => cell.trim());
        rows.push(cells);
        i += 1;
      }
      if (rows.length > 0) {
        const [head, ...body] = rows;
        html.push("<table><thead><tr>");
        for (const cell of head) {
          html.push(`<th>${inlineToHtml(cell)}</th>`);
        }
        html.push("</tr></thead><tbody>");
        for (const row of body) {
          html.push("<tr>");
          for (const cell of row) {
            html.push(`<td>${inlineToHtml(cell)}</td>`);
          }
          html.push("</tr>");
        }
        html.push("</tbody></table>");
      }
      continue;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      html.push(`<h${level}>${inlineToHtml(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      html.push(`<blockquote><p>${inlineToHtml(quoteLines.join(" "))}</p></blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      html.push("<ul>");
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const item = lines[i].trim().replace(/^[-*]\s+/, "");
        html.push(`<li>${inlineToHtml(item)}</li>`);
        i += 1;
      }
      html.push("</ul>");
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      html.push("<ol>");
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const item = lines[i].trim().replace(/^\d+\.\s+/, "");
        html.push(`<li>${inlineToHtml(item)}</li>`);
        i += 1;
      }
      html.push("</ol>");
      continue;
    }

    const para: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith(">") &&
      !lines[i].trim().startsWith("|") &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      para.push(lines[i].trim());
      i += 1;
    }
    html.push(`<p>${inlineToHtml(para.join(" "))}</p>`);
  }

  return html.join("");
}

/**
 * Сериализует HTML визуального редактора обратно в Markdown.
 */
export function reportHtmlToMarkdown(root: HTMLElement): string {
  const parts: string[] = [];

  const walkBlocks = (nodes: NodeListOf<ChildNode> | ChildNode[]) => {
    for (const node of Array.from(nodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = (node.textContent ?? "").trim();
        if (text) parts.push(text);
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;

      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === "h1") parts.push(`# ${inlineToMarkdown(el).trim()}`, "");
      else if (tag === "h2") parts.push(`## ${inlineToMarkdown(el).trim()}`, "");
      else if (tag === "h3") parts.push(`### ${inlineToMarkdown(el).trim()}`, "");
      else if (tag === "p") {
        const text = inlineToMarkdown(el).trim();
        if (text) parts.push(text, "");
      } else if (tag === "blockquote") {
        const text = inlineToMarkdown(el).trim().replace(/\n+/g, " ");
        if (text) parts.push(`> ${text}`, "");
      } else if (tag === "ul") {
        for (const li of Array.from(el.children)) {
          if (li.tagName.toLowerCase() !== "li") continue;
          parts.push(`- ${inlineToMarkdown(li).trim()}`);
        }
        parts.push("");
      } else if (tag === "ol") {
        let index = 1;
        for (const li of Array.from(el.children)) {
          if (li.tagName.toLowerCase() !== "li") continue;
          parts.push(`${index}. ${inlineToMarkdown(li).trim()}`);
          index += 1;
        }
        parts.push("");
      } else if (tag === "pre") {
        const code = el.textContent?.trim() ?? "";
        parts.push("```", code, "```", "");
      } else if (tag === "table") {
        const rows = Array.from(el.querySelectorAll("tr"));
        rows.forEach((row, rowIndex) => {
          const cells = Array.from(row.children).map((cell) =>
            inlineToMarkdown(cell).trim(),
          );
          parts.push(`| ${cells.join(" | ")} |`);
          if (rowIndex === 0) {
            parts.push(`| ${cells.map(() => "---").join(" | ")} |`);
          }
        });
        parts.push("");
      } else if (tag === "div" || tag === "section") {
        walkBlocks(el.childNodes);
      } else {
        const text = inlineToMarkdown(el).trim();
        if (text) parts.push(text, "");
      }
    }
  };

  walkBlocks(root.childNodes);
  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export interface TranscriptCue {
  time: string;
  speaker: string;
  text: string;
}

/**
 * Разбирает транскрибацию вида `[00:00] Спикер: текст`.
 */
export function parseTranscription(raw: string): TranscriptCue[] {
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  const cuePattern = /\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*([^:\n]+):\s*/g;
  const matches = [...text.matchAll(cuePattern)];
  if (matches.length === 0) {
    return [{ time: "", speaker: "Запись", text }];
  }

  const cues: TranscriptCue[] = [];
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const start = (match.index ?? 0) + match[0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? text.length) : text.length;
    cues.push({
      time: match[1],
      speaker: match[2].trim(),
      text: text.slice(start, end).replace(/\s+/g, " ").trim(),
    });
  }
  return cues.filter((cue) => cue.text);
}
