import { useState } from "react";
import {
  ChevronDown,
  ClipboardList,
  FileText,
  Search,
  ChevronRight,
  Inbox,
  Copy,
  FileSpreadsheet,
  FolderArchive,
} from "lucide-react";
import type { Member, Audit, Checked } from "./lib/model";
import { display, labels, review, type Translate } from "./lib/outputs";
type Row = { member?: Member; submissions: Checked[] };
export function Results({
  data,
  groups,
  group,
  setGroup,
  t,
  edit,
  copy,
  xlsx,
  pack,
  settings,
}: {
  settings: (panel: "copy" | "pack") => void;
  data: Audit;
  groups: ReadonlyMap<string, { group: string }>;
  group?: string;
  setGroup: (value: string | undefined) => void;
  t: Translate;
  edit: (item: Checked) => void;
  copy: () => void;
  xlsx: () => void;
  pack: () => void;
}) {
  const [tab, setTab] = useState(0),
    [q, search] = useState("");
  const people =
    group === undefined
      ? data.people
      : data.people.filter((p) => p.member.group === group);
  const files =
    group === undefined
      ? data.files
      : data.files.filter((f) =>
          f.member
            ? f.member.group === group
            : f.candidates.some((m) => m.group === group),
        );
  const hasReceived = data.people.some((p) => p.submissions.length);
  const hasMissing = data.people.some((p) => !p.submissions.length);
  const unassigned = files.filter((f) => !f.member);
  const alone = (set: Checked[]): Row[] =>
    set.map((f) => ({ submissions: [f], member: f.member }));
  const all: Row[] = [
    ...people,
    ...alone(unassigned.filter((f) => f.reason !== "ignored")),
  ];
  const tabs: [string, Row[]][] = [
    [t("全部", "All"), all],
    [t("已提交", "Received"), people.filter((p) => p.submissions.length)],
    [t("未交", "Missing"), people.filter((p) => !p.submissions.length)],
    [
      t("重复提交", "Duplicates"),
      people.filter((p) => p.submissions.length > 1),
    ],
    [t("待人工确认", "Review"), alone(files.filter(review))],
    [
      t("文件异常", "Issues"),
      alone(files.filter((p) => p.issues.length && p.reason !== "ignored")),
    ],
    [
      t("名单外", "Unmatched"),
      alone(files.filter((p) => p.reason === "outside")),
    ],
    [
      t("已忽略", "Ignored"),
      alone(files.filter((p) => p.reason === "ignored")),
    ],
  ];
  const rows = tabs[tab][1].filter(
    ({ member: m, submissions: s }) =>
      !q.trim() ||
      [
        m && display(m),
        ...s.flatMap((f) => [
          f.file.path,
          f.contentGroup,
          ...f.candidates.map(display),
        ]),
      ]
        .join(" ")
        .normalize("NFKC")
        .toLowerCase()
        .includes(q.trim().normalize("NFKC").toLowerCase()),
  );
  const { issues, reasons } = labels(t);
  return (
    <section className="card results">
      <div className="line toolbar">
        <div>
          <h2>
            <ClipboardList />
            {t("核对结果", "Results")}
          </h2>
          {group !== undefined && (
            <small>
              {t(
                "通知和导出包含所有分组。",
                "Reminders and exports include all groups.",
              )}
            </small>
          )}
        </div>
        <div className="actions">
          <div className="split">
            <button disabled={!hasMissing} onClick={copy}>
              <Copy />
              {t("复制催交通知", "Reminder")}
            </button>
            <button
              disabled={!data.people.length}
              title={t("编辑通知", "Edit reminder")}
              aria-label={t("编辑通知", "Edit reminder")}
              onClick={() => settings("copy")}
            >
              <ChevronDown />
            </button>
          </div>
          <button
            disabled={!data.people.length && !data.files.length}
            onClick={xlsx}
          >
            <FileSpreadsheet />
            {t("导出 Excel", "Excel")}
          </button>
          <div className="split">
            <button className="primary" disabled={!hasReceived} onClick={pack}>
              <FolderArchive />
              {t("打包 ZIP", "Export ZIP")}
            </button>
            <button
              className="primary"
              disabled={!hasReceived}
              title={t("命名与打包设置", "ZIP options")}
              aria-label={t("命名与打包设置", "ZIP options")}
              onClick={() => settings("pack")}
            >
              <ChevronDown />
            </button>
          </div>
        </div>
      </div>
      <div className="line filters">
        <div className="tabs">
          {tabs.map(([name, items], i) =>
            i === 7 && !items.length && tab !== 7 ? null : (
              <button
                key={i}
                aria-pressed={tab === i}
                onClick={() => setTab(i)}
              >
                {name}
                <span>{items.length}</span>
              </button>
            ),
          )}
        </div>
        <div className="actions filter-controls">
          {groups.size > 1 && (
            <select
              aria-label={t("分组", "Group")}
              value={group === undefined ? "" : groups.get(group)?.group}
              onChange={(e) =>
                setGroup(e.target.selectedOptions[0].dataset.group)
              }
            >
              <option value="">{t("全部分组", "All groups")}</option>
              {Array.from(groups, ([key, g]) => (
                <option key={key} data-group={key} value={g.group}>
                  {g.group}
                </option>
              ))}
            </select>
          )}
          <label className="search">
            <Search />
            <input
              aria-label={t("搜索", "Search")}
              type="search"
              value={q}
              placeholder={t(
                "姓名、编号、文件、组号",
                "Name, ID, file, group ID",
              )}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        </div>
      </div>
      {!rows.length ? (
        <div className="empty">
          <Inbox />
          <strong>
            {!all.length && !files.length
              ? t("等待导入数据", "Awaiting data")
              : t("没有符合条件的记录", "No matching records")}
          </strong>
          <small>
            {!all.length && !files.length
              ? t(
                  "导入名单和文件后，核对结果将显示在这里",
                  "Import a roster and files to see results here.",
                )
              : t("试试其他筛选条件", "Try another filter.")}
          </small>
        </div>
      ) : (
        <div className="table">
          <table>
            <thead>
              <tr>
                {[
                  t("姓名 / 编号", "Name / ID"),
                  t("班级 / 部门", "Group"),
                  t("收件状态", "Status"),
                  t("文件 / 匹配依据", "Files / Match"),
                  t("操作", "Action"),
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ member: m, submissions: s }) => {
                const status = !m
                  ? s[0].reason === "ignored"
                    ? 7
                    : review(s[0])
                      ? 4
                      : 6
                  : s.length === 0
                    ? 2
                    : (tab === 5
                          ? people.find((p) => p.member === m)!.submissions
                              .length
                          : s.length) > 1
                      ? 3
                      : 1;
                return (
                  <tr key={m && tab !== 5 ? "m" + m.key : "f" + s[0].file.key}>
                    <td>
                      <strong>{m?.name || "—"}</strong>
                      <small>{m?.id}</small>
                    </td>
                    <td>{m?.group || "—"}</td>
                    <td>
                      <span className={"tag c" + status}>
                        {tabs[status][0]}
                      </span>
                    </td>
                    <td colSpan={2}>
                      {s.length
                        ? s.map((f) => (
                            <button
                              className="file"
                              key={f.file.key}
                              onClick={() => edit(f)}
                            >
                              <FileText />
                              <span className="meta">
                                <span>{f.file.path}</span>
                                <small>
                                  {reasons[f.reason]} ·{" "}
                                  {f.file.size.toLocaleString()} B{" "}
                                  {review(f)
                                    ? " · " +
                                      f.candidates
                                        .slice(0, 3)
                                        .map((m) => m.name)
                                        .join(" / ")
                                    : ""}
                                </small>
                              </span>
                              {f.issues.map((i) => (
                                <span
                                  key={i}
                                  className={
                                    i === "sameContent"
                                      ? "tag same-content"
                                      : "tag c2"
                                  }
                                >
                                  {issues[i]}
                                  {i === "sameContent" && (
                                    <>
                                      {" "}
                                      <strong>{f.contentGroup}</strong>
                                    </>
                                  )}
                                </span>
                              ))}
                              <b>
                                {t("调整", "Edit")}
                                <ChevronRight />
                              </b>
                            </button>
                          ))
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
