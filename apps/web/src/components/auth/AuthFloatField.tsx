import { areas as seedAreas, documents as seedDocuments } from "../../data/mock";
import type { Area, Document } from "../../types";
import { DocumentCard } from "../areas/DocumentCard";
import { FolderCard } from "../areas/FolderCard";
import { pickFolderCover } from "../../data/folderCovers";

type FloatKind = "doc" | "folder";

interface FloatItem {
  kind: FloatKind;
  area?: Area;
  document?: Document;
}

const EXTRA_FOLDERS: Area[] = [
  {
    id: "float-yumi",
    title: "ЙУМИ",
    subtitle: "8 файлов",
    fileCount: 8,
    coverUrl: pickFolderCover(0),
    visibility: "private",
    origin: "owned",
    previewDocs: [
      { title: "Проблема 1", hasLines: true },
      { title: "Голосовое", hasLines: true },
      { title: "Заметка", hasLines: false },
    ],
  },
  {
    id: "float-group-1",
    title: "Группа номер 1",
    subtitle: "4 файла",
    fileCount: 4,
    coverUrl: pickFolderCover(1),
    visibility: "shared",
    origin: "owned",
    memberCount: 3,
    previewDocs: [
      { title: "Протокол", hasLines: true },
      { title: "Черновик", hasLines: false },
      { title: "Итоги", hasLines: true },
    ],
  },
];

const FLOAT_ITEMS: FloatItem[] = [
  { kind: "folder", area: seedAreas[0] },
  { kind: "doc", document: seedDocuments[0] },
  { kind: "folder", area: EXTRA_FOLDERS[0] },
  { kind: "doc", document: seedDocuments[2] },
  { kind: "folder", area: seedAreas[1] },
  { kind: "doc", document: seedDocuments[4] },
  { kind: "folder", area: EXTRA_FOLDERS[1] },
  { kind: "doc", document: seedDocuments[1] },
  { kind: "folder", area: seedAreas[2] },
  { kind: "folder", area: seedAreas[3] },
  { kind: "doc", document: seedDocuments[5] },
  { kind: "folder", area: seedAreas[0] },
];

/** Rising workspace cards — same FolderCard / DocumentCard as the app. */
export function AuthFloatField() {
  return (
    <ul className="auth-float-field" aria-hidden="true">
      {FLOAT_ITEMS.map((item, index) => (
        <li
          key={`${item.kind}-${item.area?.id ?? item.document?.id}-${index}`}
          className={`auth-float-item auth-float-item-${index + 1}`}
        >
          <div className="auth-float-card pointer-events-none h-full w-full select-none">
            {item.kind === "folder" && item.area ? (
              <FolderCard area={item.area} />
            ) : item.document ? (
              <DocumentCard document={item.document} />
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
