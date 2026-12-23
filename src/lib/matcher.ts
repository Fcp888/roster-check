import { checkFile } from "./fileChecks";
import {
  compact,
  compare,
  normalize,
  splitPath,
  type Audit,
  type Checked,
  type LocalFile,
  type Match,
  type Member,
  type Overrides,
  type Rules,
  type Strategy,
} from "./model";

const latin = /[a-z\d]/i;
const han = /\p{Script=Han}/u;
// Require boundaries for Latin words and digit runs. Punctuation within names is optional.
function pattern(value: string, isId = false) {
  const key = compact(value);
  if (!key) return null;
  const numeric = isId && /^\d+$/.test(key);
  const boundary = "[a-z0-9]";
  const body = Array.from(key).join(numeric ? "[\\s]*" : "[^\\p{L}\\p{N}]*");
  return new RegExp(
    (latin.test(key[0]) ? "(?<!" + boundary + ")" : "") +
      body +
      (latin.test(key.at(-1)!) ? "(?!" + boundary + ")" : ""),
    "u",
  );
}
function index(member: Member) {
  return {
    member,
    id: pattern(member.id, true),
    name: pattern(member.name),
    key: compact(member.name),
    idKey: compact(member.id),
  };
}
type Indexed = ReturnType<typeof index>;
const lookalikes: Record<string, string> = {
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  х: "x",
  і: "i",
  у: "y",
  ο: "o",
  α: "a",
  "0": "o",
  "1": "i",
};
const skeleton = (s: string) =>
  s.replace(/[аеорсхіуοα01]/g, (c) => lookalikes[c]);
function similar(key: string, text: string) {
  if (key.length < 2) return false;
  if (skeleton(text).includes(skeleton(key))) return true;
  if (han.test(key[0]) && text.includes(key[0])) return true;
  if (key.length < 3) return false;
  // One deletion (also catches a partial given name), replacement or insertion.
  for (let i = 0; i < key.length; i++) {
    const prefix = key.slice(0, i),
      suffix = key.slice(i + 1);
    if (text.includes(prefix + suffix)) return true;
    const pos = text.indexOf(prefix);
    if (pos !== -1 && text.startsWith(suffix, pos + i + 1)) return true;
    if (pos !== -1 && text.startsWith(key.slice(i), pos + i + 1)) return true;
  }
  return false;
}
function resolve(pool: Indexed[], path: string): Match {
  const { stem, parent } = splitPath(path);
  const fields = [normalize(stem), normalize(parent)];
  // Most pairs can be rejected with a substring check before testing boundaries.
  const parts = fields.map(compact);
  const exact = (key: string, pattern: RegExp | null) =>
    pattern &&
    parts.some((part, i) => part.includes(key) && pattern.test(fields[i]));
  const ids = pool.filter((p) => exact(p.idKey, p.id));
  const names = pool.filter((p) => exact(p.key, p.name));
  const candidates = Array.from(
    new Set([...ids, ...names].map((p) => p.member)),
  );
  // A unique ID can disambiguate a shared name, but cannot overrule a different identity.
  if (
    ids.length === 1 &&
    (!names.length ||
      (names.includes(ids[0]) && names.every((n) => n.key === ids[0].key)))
  ) {
    return { member: ids[0].member, reason: "id", candidates };
  }
  if (!ids.length && names.length === 1)
    return { member: names[0].member, reason: "name", candidates };
  if (candidates.length) return { reason: "conflict", candidates };
  const tokens = fields
    .flatMap((field) => field.split(/[^\p{L}\p{N}]/u))
    .filter(Boolean);
  const hints = pool
    .filter(
      (p) =>
        parts.some((f) => similar(p.key, f)) ||
        (p.idKey &&
          tokens.some(
            (token) =>
              token !== p.idKey &&
              token.length === p.idKey.length &&
              skeleton(token) === skeleton(p.idKey),
          )),
    )
    .map((p) => p.member);
  return { reason: hints.length ? "similar" : "outside", candidates: hints };
}
export function match(members: Member[], path: string) {
  return resolve(members.map(index), path);
}
function markSameContent(records: Checked[]) {
  const groups = new Map<string, Checked[]>();
  for (const record of records) {
    if (record.reason === "ignored" || !record.file.size) continue;
    const { sha256 } = record.file;
    if (sha256 === null) record.issues.push("contentUnchecked");
    if (!sha256) continue;
    const group = groups.get(sha256) ?? [];
    group.push(record);
    groups.set(sha256, group);
  }
  let count = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const id = "C" + String(++count).padStart(3, "0");
    for (const record of group) {
      record.contentGroup = id;
      record.issues.push("sameContent");
    }
  }
}
export function audit(
  members: Member[],
  files: LocalFile[],
  rules: Rules,
  overrides: Overrides = {},
): Audit {
  const pool = members.map(index);
  const byKey = new Map(pool.map((p) => [p.member.key, p]));
  const assigned = new Map<string, Checked[]>();
  const checked = files.map((file) => {
    const override = overrides[file.key];
    const manual = override && byKey.get(override);
    const result: Match =
      override === "ignore"
        ? { reason: "ignored", candidates: [] }
        : manual
          ? { reason: "manual", member: manual.member, candidates: [] }
          : resolve(pool, file.path);
    const issues = checkFile(file, rules);
    const record = { ...result, file, issues };
    if (record.member) {
      const { id, name } = byKey.get(record.member.key)!;
      const stem = normalize(splitPath(file.path).stem);
      const rule = rules.naming;
      if (
        ((rule === "id" || rule === "both") && !id?.test(stem)) ||
        ((rule === "name" || rule === "both") && !name?.test(stem))
      )
        issues.push("naming");
      const list = assigned.get(record.member.key) ?? [];
      list.push(record);
      assigned.set(record.member.key, list);
    }
    return record;
  });
  if (rules.sameContent) markSameContent(checked);
  return {
    files: checked,
    people: members.map((member) => ({
      member,
      submissions: assigned.get(member.key) ?? [],
    })),
  };
}
export function choose(files: Checked[], strategy: Strategy) {
  const sorted = [...files].sort(
    ({ file: a }, { file: b }) =>
      (strategy === "keep-largest"
        ? b.size - a.size
        : b.modified - a.modified) ||
      b.modified - a.modified ||
      b.size - a.size ||
      compare(a.path, b.path) ||
      compare(a.key, b.key),
  );
  return strategy === "keep-all-numbered" ? sorted : sorted.slice(0, 1);
}
