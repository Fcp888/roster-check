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

function blankGroup(names: Set<string>, t: Translate) {
  const label = t("未分组", "Other");
  let name = label;
  for (let i = 2; names.has(name); i++) name = `${label} (${i})`;
  return name;
}

// Keep the original key (including "") for selection across language changes.
export function groupsByName({ people }: Audit, t: Translate) {
  const names = new Set(people.map((p) => p.member.group));
  const other = blankGroup(names, t);
  const groups = new Map<
    string,
    {
      group: string;
      total: number;
      received: number;
      missing: number;
      duplicates: number;
      rate: number;
    }
  >();
  for (const key of names)
    groups.set(key, {
      group: key || other,
      total: 0,
      received: 0,
      missing: 0,
      duplicates: 0,
      rate: 0,
    });
  for (const { member, submissions } of people) {
    const g = groups.get(member.group)!;
    g.total++;
    if (submissions.length) g.received++;
    else g.missing++;
    if (submissions.length > 1) g.duplicates++;
  }
  for (const g of groups.values()) g.rate = g.received / g.total;
  return groups;
}

export function groupStats(audit: Audit, t: Translate) {
  return Array.from(groupsByName(audit, t).values());
}

export const percent = (rate: number) => Math.round(rate * 1000) / 10 + "%";
const memberHeader = (t: Translate) => [
  t("编号", "ID"),
  t("姓名", "Name"),
  t("分组", "Group"),
];
const groupHeader = (t: Translate) => [
  t("分组", "Group"),
  t("人数", "Members"),
  t("已提交", "Received"),
  t("未交", "Missing"),
  t("重复提交", "Duplicates"),
  t("提交率", "Rate"),
];

export function missingCsvRows({ people }: Audit, t: Translate) {
  return [
    memberHeader(t),
    ...people
      .filter((p) => !p.submissions.length)
      .map(({ member: m }) => [m.id, m.name, m.group]),
  ];
}

function markdownText(value: string) {
  return value.replace(/[\r\n]+/g, " ").replace(/[\\|`*_~[\]<>]/g, "\\$&");
}

export function markdownSummary(audit: Audit, t: Translate) {
  const groups = groupsByName(audit, t);
  const missing = new Map<string, string[]>();
  let received = 0,
    duplicates = 0;
  const header = groupHeader(t);
  const lines = [
    `| ${header.join(" | ")} |`,
    "| --- | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const [key, g] of groups) {
    received += g.received;
    duplicates += g.duplicates;
    if (g.missing) missing.set(key, []);
    lines.push(
      `| ${markdownText(g.group)} | ${g.total} | ${g.received} | ${g.missing} | ${g.duplicates} | ${percent(g.rate)} |`,
    );
  }
  for (const { member: m, submissions } of audit.people) {
    if (!submissions.length)
      missing
        .get(m.group)!
        .push(markdownText([m.name, m.id].filter(Boolean).join(" · ")));
  }
  const total = audit.people.length;
  const counts = [
    total,
    received,
    total - received,
    duplicates,
    percent(total ? received / total : 0),
  ];
  return [
    "# " + t("收件概览", "Submission summary"),
    counts.map((n, i) => `${header[i + 1]} ${n}`).join(" · "),
    "## " + t("分组统计", "By group"),
    lines.join("\n"),
    "## " + t("未交名单", "Missing members"),
    Array.from(
      missing,
      ([key, names]) =>
        `- **${markdownText(groups.get(key)!.group)}** (${names.length})  ${names.join(t("、", ", "))}`,
    ).join("\n") || t("无", "None"),
  ].join("\n\n");
}

export function reminder(
  missing: Member[],
  template: string,
  deadline: string,
  t: Translate,
) {
  const groups = new Map<string, string[]>();
  const other = blankGroup(new Set(missing.map((m) => m.group)), t);
  for (const m of missing) {
    const key = m.group || other;
    const list = groups.get(key) ?? [];
    list.push("@" + (m.name || m.id));
    groups.set(key, list);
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
  const memberHead = memberHeader(t);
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
    [t("分组统计", "By group")]: [
      groupHeader(t),
      ...groupStats(audit, t).map((g) => [
        g.group,
        g.total,
        g.received,
        g.missing,
        g.duplicates,
        g.rate,
      ]),
    ],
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
    if (name === "By group" || name === "分组统计") {
      for (let row = 2; row <= rows.length; row++) ws["F" + row].z = "0.0%";
    }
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
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
