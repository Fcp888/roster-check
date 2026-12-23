import {
  splitPath,
  type Audit,
  type Checked,
  type Issue,
  type Match,
  type Member,
} from "./model";
import { reportName, type Planned } from "./renamer";

export type Translate = (zh: string, en: string) => string;
export function labels(t: Translate) {
  const reasons: Record<Match["reason"], string> = {
    id: t("编号匹配", "ID"),
    name: t("姓名匹配", "Name"),
    conflict: t("身份冲突", "Conflict"),
    similar: t("近似姓名", "Similar"),
    outside: t("名单外", "Unmatched"),
    ignored: t("已忽略", "Ignored"),
    manual: t("手动指定", "Manual"),
  };
  const issues: Record<Issue, string> = {
    empty: t("空文件", "Empty"),
    small: t("过小", "Too small"),
    large: t("过大", "Too large"),
    signature: t("文件头异常", "Bad header"),
    extension: t("扩展名异常", "Wrong extension"),
    naming: t("命名不符", "Naming"),
    sameContent: t("相同内容", "Same content"),
    contentUnchecked: t("内容未比对", "Content unchecked"),
    unreadable: t("读取失败", "Unreadable"),
  };
  return { reasons, issues };
}
export const review = (r: Checked) =>
  r.reason === "similar" || r.reason === "conflict";
export const display = (m: Member) =>
  [m.name, m.id, m.group].filter(Boolean).join(" · ");
export function reminder(
  missing: Member[],
  template: string,
  deadline: string,
  t: Translate,
) {
  const groups = new Map<string, string[]>();
  for (const m of missing) {
    const key = m.group || t("未分组", "Other");
    groups.set(key, [...(groups.get(key) ?? []), "@" + (m.name || m.id)]);
  }
  const list = Array.from(
    groups,
    ([k, v]) => k + " (" + v.length + ")  " + v.join(" "),
  ).join("\n");
  const vars: Record<string, string> = {
    list,
    count: String(missing.length),
    deadline: deadline || t("【截止时间】", "[deadline]"),
  };
  return template.replace(/\{(count|deadline|list)\}/g, (_, k) => vars[k]);
}
export function sheets(audit: Audit, plan: Planned[], t: Translate) {
  const { people, files } = audit;
  const { reasons, issues } = labels(t);
  const index = new Map(plan.map((p) => [p.record, p.path]));
  const active = files.filter((f) => f.reason !== "ignored");
  const contentGroups = (records: Checked[]) =>
    new Set(records.map((r) => r.contentGroup).filter(Boolean));
  const count = people.filter((p) => p.submissions.length).length;
  const summary = [
    [t("项目", "Metric"), t("数量", "Count")],
    [t("名单人数", "Members"), people.length],
    [t("已提交", "Received"), count],
    [t("未交", "Missing"), people.length - count],
    [
      t("重复提交人数", "Members with duplicates"),
      people.filter((p) => p.submissions.length > 1).length,
    ],
    [t("文件", "Files"), files.length],
    [t("待人工确认", "Review"), files.filter(review).length],
    [
      t("名单外", "Unmatched"),
      files.filter((f) => f.reason === "outside").length,
    ],
    [
      t("异常文件", "Flagged files"),
      active.filter((f) => f.issues.length).length,
    ],
    [t("相同内容组数", "Same content groups"), contentGroups(active).size],
    [t("已忽略", "Ignored"), files.length - active.length],
    [t("打包文件", "Selected"), plan.length],
  ];
  const memberHead = [t("编号", "ID"), t("姓名", "Name"), t("分组", "Group")];
  const detail = [
    [
      ...memberHead,
      t("状态", "Status"),
      t("文件数", "Files"),
      t("异常数", "Flagged files"),
      t("原始路径", "Source paths"),
      t("打包路径", "ZIP paths"),
      t("相同内容组号", "Same content IDs"),
    ],
    ...people.map(({ member: m, submissions: s }) => [
      m.id,
      m.name,
      m.group,
      !s.length
        ? t("未交", "Missing")
        : s.length === 1
          ? t("已提交", "Received")
          : t("重复提交", "Duplicate"),
      s.length,
      s.filter((f) => f.issues.length).length,
      s.map((f) => f.file.path).join("\n"),
      s
        .map((f) => index.get(f))
        .filter(Boolean)
        .join("\n"),
      [...contentGroups(s)].join(", "),
    ]),
  ];
  const fileRows = [
    [
      t("路径", "Path"),
      ...memberHead,
      t("匹配", "Match"),
      t("候选人", "Candidates"),
      t("异常", "Issues"),
      t("扩展名", "Extension"),
      "Bytes",
      "UTC",
      t("打包路径", "ZIP path"),
      t("相同内容组号", "Same content ID"),
    ],
    ...files.map((r) => [
      r.file.path,
      r.member?.id || "",
      r.member?.name || "",
      r.member?.group || "",
      reasons[r.reason],
      r.member ? "" : r.candidates.map(display).join("\n"),
      r.issues.map((i) => issues[i]).join(", "),
      splitPath(r.file.path).ext,
      r.file.size,
      new Date(r.file.modified).toISOString(),
      index.get(r) || "",
      r.contentGroup || "",
    ]),
  ];
  return {
    [t("汇总", "Summary")]: summary,
    [t("成员明细", "Members")]: detail,
    [t("文件核查", "File issues")]: fileRows,
  };
}
export type Sheets = ReturnType<typeof sheets>;
export function csv(rows: (string | number)[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((v) => {
            const text = String(v);
            return (
              '"' +
              (/^[\s\uFEFF]*[=+\-@\t\r\n＝＋－＠]/u.test(text) ? "'" : "") +
              text.replaceAll('"', '""') +
              '"'
            );
          })
          .join(","),
      )
      .join("\r\n")
  );
}
export async function excel(data: Sheets) {
  const x = await import("xlsx");
  const book = x.utils.book_new();
  for (const [name, rows] of Object.entries(data)) {
    const ws = x.utils.aoa_to_sheet(
      rows.map((row) =>
        row.map((v) => (typeof v === "string" ? v.slice(0, 32767) : v)),
      ),
    );
    ws["!cols"] = rows[0].map((_, i) => ({
      wch: Math.min(
        65,
        Math.max(
          15,
          ...rows.slice(0, 100).map((r) => String(r[i]).length * 1.5 + 2),
        ),
      ),
    }));
    ws["!autofilter"] = { ref: ws["!ref"]! };
    x.utils.book_append_sheet(book, ws, name);
  }
  return new Blob(
    [x.write(book, { type: "array", bookType: "xlsx", compression: true })],
    {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  );
}
export async function zip(plan: Planned[], report?: Sheets) {
  const JSZip = (await import("jszip")).default;
  const archive = new JSZip();
  for (const item of plan)
    archive.file(item.path, await item.record.file.blob.arrayBuffer(), {
      date: new Date(item.record.file.modified),
    });
  if (report) archive.file(reportName, csv(Object.values(report)[1]));
  return archive.generateAsync({ type: "blob" });
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
