import { choose } from "./matcher";
import { splitPath, type Audit, type Checked, type Strategy } from "./model";
export type Options = {
  template: string;
  group: boolean;
  report: boolean;
  includeIssues: boolean;
};
export const initialOptions: Options = {
  template: "{id}_{name}.{ext}",
  group: false,
  report: true,
  includeIssues: false,
};
export const reportName = "核对报告.csv";
export function safe(value: string, limit = 140) {
  let s = value
    .normalize("NFKC")
    .replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(0, limit)
    .replace(/[\uD800-\uDBFF]$/, "")
    .replace(/[. ]+$/, "");
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9]|conin\$|conout\$)\s*(\.|$)/i.test(s))
    s = "_" + s;
  return s || "_";
}
export type Planned = { path: string; record: Checked };
export function plan(audit: Audit, options: Options, strategy: Strategy) {
  const used = new Set(options.report ? [reportName.toLowerCase()] : []);
  const groups = new Map<string, string>();
  function unique(dir: string, base: string, ext: string) {
    let path = dir + base + ext;
    for (let n = 2; used.has(path.toLowerCase()); n++)
      path = dir + base + "_" + n + ext;
    used.add(path.toLowerCase());
    return path;
  }
  const result: Planned[] = [];
  for (const { member, submissions } of audit.people) {
    const kept = choose(
      submissions.filter(
        (f) =>
          !f.issues.includes("unreadable") &&
          (options.includeIssues ||
            f.issues.every(
              (i) => i === "sameContent" || i === "contentUnchecked",
            )),
      ),
      strategy,
    );
    kept.forEach((record, i) => {
      const { stem, ext } = splitPath(record.file.path);
      const { group, name, id } = member;
      if (options.group && !groups.has(group))
        groups.set(group, unique("", safe(group, 60), "") + "/");
      const dir = groups.get(group) || "";
      const vars: Record<string, string> = {
        id,
        name,
        group,
        orig: stem,
        seq: String(i + 1),
        ext,
      };
      const template = options.template.trim() || initialOptions.template;
      const raw = template.replace(
        /\{(id|name|orig|ext|group|seq)\}/g,
        (_, k) => vars[k],
      );
      const suffix = ext ? "." + safe(ext, 24) : "";
      const body =
        template.endsWith("{ext}") && ext
          ? /[._]\{ext\}$/.test(template)
            ? raw.slice(0, -ext.length - 1)
            : raw.slice(0, -ext.length)
          : raw;
      const sequence =
        kept.length > 1 && i > 0 && !template.includes("{seq}")
          ? "_" + (i + 1)
          : "";
      const base = safe(body) + sequence;
      result.push({ record, path: unique(dir, base, suffix) });
    });
  }
  return result;
}
