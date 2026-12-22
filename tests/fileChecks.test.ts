import { it, expect } from "vitest";
import {
  isJunk,
  checkFile,
  validHeader,
  ingest,
  dropped,
} from "../src/lib/fileChecks";
import { defaults } from "../src/lib/model";
import { file } from "./fixtures";
it.each([".DS_Store", "x/Thumbs.db", "desktop.INI", "x/~$report.xlsx"])(
  "skips %s",
  (s) => expect(isJunk(s)).toBe(true),
);
it("keeps similarly named files", () =>
  expect(isJunk("desktop.ini.pdf")).toBe(false));
it.each([
  ["png", [137, 80, 78, 71, 13, 10, 26, 10]],
  ["jpg", [255, 216, 255]],
  ["jpeg", [255, 216, 255]],
  ["pdf", [37, 80, 68, 70, 45]],
  ["docx", [80, 75, 3, 4]],
  ["xlsx", [80, 75, 3, 4]],
  ["zip", [80, 75, 5, 6]],
  ["7z", [55, 122, 188, 175, 39, 28]],
  ["rar", [82, 97, 114, 33, 26, 7]],
  ["webp", [82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]],
] as [string, number[]][])("checks %s header and truncation", (ext, bytes) => {
  expect(validHeader(ext, new Uint8Array(bytes))).toBe(true);
  expect(validHeader(ext, new Uint8Array(bytes.slice(0, -1)))).toBe(false);
  expect(validHeader(ext, new Uint8Array())).toBe(false);
});
it("reports independent issues, empty and unreadable bytes", () => {
  expect(checkFile(file("x.jpg"), { ...defaults, max: 1 })).toEqual([
    "large",
    "extension",
    "signature",
  ]);
  expect(
    checkFile(file("x.docx"), { ...defaults, min: 100, magic: false }),
  ).toEqual(["small"]);
  expect(checkFile(file("x.pdf", "x", 1, ""), defaults)).toEqual(["empty"]);
  expect(checkFile({ ...file("x.pdf"), header: null }, defaults)).toEqual([
    "unreadable",
  ]);
  expect(checkFile(file("X.PDF"), defaults)).toEqual([]);
});
it("counts skipped files and only reads the header", async () => {
  const f = new File(["x".repeat(100)], "x");
  const result = await ingest(
    ["x.docx", "folder/desktop.ini"].map((path) => ({ path, file: f })),
    4,
  );
  expect(result.skipped).toBe(1);
  expect(result.files[0].key).toBe("4");
  expect(result.files[0].header).toHaveLength(16);
});
it("drains multiple directory batches recursively", async () => {
  const entry = (path: string) => ({
    isFile: true,
    fullPath: path,
    file: (done: Function) => done(new File([], path)),
  });
  const directory = (...children: unknown[]) => ({
    isDirectory: true,
    createReader: () => ({
      readEntries: (done: Function) =>
        done(children.length ? [children.shift()] : []),
    }),
  });
  const root = directory(entry("/root/a"), directory(entry("/root/sub/b")));
  const data = {
    items: [
      { kind: "file", webkitGetAsEntry: () => root, getAsFile: () => null },
    ],
  } as unknown as DataTransfer;
  expect((await dropped(data)).map((i) => i.path)).toEqual([
    "root/a",
    "root/sub/b",
  ]);
});
