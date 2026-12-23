export type Member = { key: string; id: string; name: string; group: string };
export type LocalFile = {
  key: string;
  path: string;
  size: number;
  modified: number;
  blob: Blob;
  header: Uint8Array | null;
  sha256?: string | null; // Absent until needed, null if the check failed.
};
export type Issue =
  | "empty"
  | "small"
  | "large"
  | "extension"
  | "signature"
  | "naming"
  | "sameContent"
  | "contentUnchecked"
  | "unreadable";
export type Strategy = "keep-latest" | "keep-largest" | "keep-all-numbered";
export type Rules = {
  allowed: string[];
  min: number;
  max: number;
  magic: boolean;
  sameContent: boolean;
  naming: "any" | "id" | "name" | "both";
  strategy: Strategy;
};
export const presets = {
  docs: ["doc", "docx", "pdf"],
  images: ["jpg", "jpeg", "png", "webp"],
  archives: ["zip", "rar", "7z"],
  sheets: ["xls", "xlsx", "csv"],
};
export const defaults: Rules = {
  allowed: presets.docs,
  min: 0,
  max: 0,
  magic: true,
  sameContent: true,
  naming: "any",
  strategy: "keep-latest",
};
export type Match = {
  reason:
    "id" | "name" | "conflict" | "similar" | "outside" | "manual" | "ignored";
  member?: Member;
  candidates: Member[];
};
export type Checked = Match & {
  file: LocalFile;
  issues: Issue[];
  contentGroup?: string;
};
export type Overrides = Record<string, string | undefined>;
export type Audit = {
  files: Checked[];
  people: { member: Member; submissions: Checked[] }[];
};
export const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export function splitPath(path: string) {
  const parts = path.replaceAll("\\", "/").split("/");
  const base = parts.pop()!;
  const dot = base.lastIndexOf(".");
  return {
    base,
    parent: parts.pop() || "",
    stem: dot > 0 ? base.slice(0, dot) : base,
    ext: dot > 0 ? base.slice(dot + 1).toLowerCase() : "",
  };
}
export const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{Cf}\uFE00-\uFE0F]/gu, "");
export const compact = (s: string) =>
  normalize(s).replace(/[^\p{L}\p{N}]/gu, "");
