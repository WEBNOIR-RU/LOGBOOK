const COVER_VERSION = "v2";

/** Обложки папок — раздаются по кругу при создании. */
export const FOLDER_COVERS = [
  `/folder-covers/01.png?${COVER_VERSION}`,
  `/folder-covers/02.png?${COVER_VERSION}`,
  `/folder-covers/03.png?${COVER_VERSION}`,
  `/folder-covers/04.png?${COVER_VERSION}`,
  `/folder-covers/05.png?${COVER_VERSION}`,
  `/folder-covers/06.png?${COVER_VERSION}`,
  `/folder-covers/07.png?${COVER_VERSION}`,
  `/folder-covers/08.png?${COVER_VERSION}`,
  `/folder-covers/09.png?${COVER_VERSION}`,
  `/folder-covers/10.png?${COVER_VERSION}`,
] as const;

export function pickFolderCover(index: number): string {
  const safeIndex =
    ((index % FOLDER_COVERS.length) + FOLDER_COVERS.length) % FOLDER_COVERS.length;
  return FOLDER_COVERS[safeIndex];
}

export function pickRandomFolderCover(): string {
  const index = Math.floor(Math.random() * FOLDER_COVERS.length);
  return FOLDER_COVERS[index];
}

/** Map a cover URL to the API `color_key` (e.g. `/folder-covers/03.png` → `"3"`). */
export function colorKeyFromCoverUrl(coverUrl: string): string {
  const match = /\/folder-covers\/0*(\d+)\.png/i.exec(coverUrl);
  if (match) return match[1];
  return "blue";
}
