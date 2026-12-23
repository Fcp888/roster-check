import { splitPath, type Issue, type LocalFile, type Rules } from "./model";
export function isJunk(path: string) {
  if (/(?:^|\/)__MACOSX(?:\/|$)/i.test(path)) return true;
  return /^(?:\.ds_store$|thumbs\.db$|desktop\.ini$|~\$|\._)/i.test(
    splitPath(path).base,
  );
}
export function validHeader(ext: string, bytes: Uint8Array) {
  const starts = (...signature: number[]) =>
    signature.every((v, i) => bytes[i] === v);
  switch (ext.toLowerCase()) {
    case "docx":
    case "xlsx":
    case "pptx":
      return starts(80, 75, 3, 4);
    case "zip":
      return (
        starts(80, 75, 3, 4) || starts(80, 75, 5, 6) || starts(80, 75, 7, 8)
      );
    case "pdf":
      return starts(37, 80, 68, 70, 45);
    case "jpg":
    case "jpeg":
      return starts(255, 216, 255);
    case "png":
      return starts(137, 80, 78, 71, 13, 10, 26, 10);
    case "webp":
      return (
        starts(82, 73, 70, 70) &&
        String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
      );
    case "7z":
      return starts(55, 122, 188, 175, 39, 28);
    case "rar":
      return starts(82, 97, 114, 33, 26, 7);
    default:
      return true;
  }
}
export function checkFile(file: LocalFile, rules: Rules): Issue[] {
  const { ext } = splitPath(file.path);
  const issues: Issue[] = [];
  if (!file.size) issues.push("empty");
  else if (file.size < rules.min) issues.push("small");
  if (rules.max && file.size > rules.max) issues.push("large");
  if (rules.allowed.length && !rules.allowed.includes(ext))
    issues.push("extension");
  if (!file.header) issues.push("unreadable");
  else if (rules.magic && file.size && !validHeader(ext, file.header))
    issues.push("signature");
  return issues;
}
// Include previous imports so a formerly unique size can acquire a match.
export async function hashCandidates(files: LocalFile[], enabled: boolean) {
  if (!enabled) return files;
  const counts = new Map<number, number>();
  for (const { size, header } of files)
    if (size && header) counts.set(size, (counts.get(size) ?? 0) + 1);

  const result = files.slice();
  const subtle = globalThis.crypto?.subtle;
  for (const [i, file] of files.entries()) {
    if (!file.header || file.sha256 || (counts.get(file.size) ?? 0) < 2)
      continue;
    // Web Crypto needs the whole file. Read one at a time and cache only the digest.
    let sha256 = null;
    if (subtle) {
      try {
        const digest = await subtle.digest(
          "SHA-256",
          await file.blob.arrayBuffer(),
        );
        sha256 = Array.from(new Uint8Array(digest), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
      } catch {
        // A failed read or digest must not group files or abort the batch.
      }
    }
    result[i] = { ...file, sha256 };
  }
  return result;
}

export type InputFile = { file: File; path: string };
export async function ingest(inputs: InputFile[], start: number) {
  const clean = inputs.filter((i) => !isJunk(i.path));
  const files: LocalFile[] = [];
  for (let i = 0; i < clean.length; i += 24) {
    files.push(
      ...(await Promise.all(
        clean.slice(i, i + 24).map(async ({ file, path }, j) => {
          let header = null;
          try {
            header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
          } catch {
            /* Surface unreadable files as validation issues. */
          }
          return {
            blob: file,
            path,
            size: file.size,
            modified: file.lastModified,
            key: String(start + i + j),
            header,
          };
        }),
      )),
    );
  }
  return { files, skipped: inputs.length - clean.length };
}
async function walk(entry: FileSystemEntry, out: InputFile[]) {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) =>
      (entry as FileSystemFileEntry).file(resolve, reject),
    );
    out.push({ file, path: entry.fullPath.replace(/^\//, "") });
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // Chromium may return only 100 entries per call.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      if (!batch.length) break;
      for (const child of batch) await walk(child, out);
    }
  }
}
export function picked(files: FileList): InputFile[] {
  return Array.from(files, (file) => ({
    file,
    path: file.webkitRelativePath || file.name,
  }));
}
export async function dropped(data: DataTransfer) {
  // Capture every handle synchronously while the drop event still owns the data.
  const items = Array.from(data.items)
    .filter((i) => i.kind === "file")
    .map((i) => ({ entry: i.webkitGetAsEntry?.(), file: i.getAsFile() }));
  if (!items.length) return picked(data.files);
  const out: InputFile[] = [];
  for (const { entry, file } of items) {
    if (entry) await walk(entry, out);
    else if (file) out.push({ file, path: file.name });
    else throw Error("drop");
  }
  return out;
}
