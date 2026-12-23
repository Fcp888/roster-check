import { ArrowLeftRight } from "lucide-react";
import { inspectTable, members, type Table } from "../lib/rosterParser";
import { display, type Translate } from "../lib/outputs";

export function ColumnMapper({
  table,
  change,
  apply,
  t,
}: {
  table: Table;
  change: (next: Table) => void;
  apply: () => void;
  t: Translate;
}) {
  const list = members(table);
  const { hasHeader, duplicateColumns, hasEncodingIssue } = inspectTable(table);
  const columns = Array.from({ length: table.width }, (_, i) => i);
  const fieldLabels = {
    id: t("学号 / 编号", "ID"),
    name: t("姓名", "Name"),
    group: t("班级 / 部门", "Group"),
  };

  const canSwap = table.columns.id >= 0 || table.columns.name >= 0;
  function swapIdAndName() {
    change({
      ...table,
      columns: {
        ...table.columns,
        id: table.columns.name,
        name: table.columns.id,
      },
    });
  }

  return (
    <>
      <div className="map-bar">
        <span className={hasHeader ? "tag c1" : "tag c3"}>
          {hasHeader
            ? t(
                `已自动识别第 ${table.header + 1} 行表头`,
                `Header detected at row ${table.header + 1}`,
              )
            : t(
                "未检测到表头，已按内容推测列",
                "No header found · columns guessed",
              )}
        </span>
        {canSwap && (
          <button type="button" onClick={swapIdAndName}>
            <ArrowLeftRight />
            {t("交换学号 / 姓名", "Swap ID / Name")}
          </button>
        )}
      </div>
      {hasEncodingIssue && (
        <div className="warning" role="status">
          {t(
            "检测到疑似乱码字符，请将文件另存为 UTF-8 CSV / Excel 后重新导入，或直接粘贴文本。",
            "Garbled characters detected. Save the file as UTF-8 CSV or Excel, or paste the text directly.",
          )}
        </div>
      )}
      {duplicateColumns.length > 0 && (
        <div className="warning" role="status">
          {duplicateColumns
            .map(([a, b]) =>
              t(
                `「${fieldLabels[a]}」与「${fieldLabels[b]}」选择了同一列，请改为不同列。`,
                `"${fieldLabels[a]}" and "${fieldLabels[b]}" use the same column. Pick distinct columns.`,
              ),
            )
            .join(" ")}
        </div>
      )}
      <label>
        {t("表头行", "Header row")}
        <select
          value={table.header}
          onChange={(e) => change({ ...table, header: Number(e.target.value) })}
        >
          <option value={-1}>{t("无表头", "None")}</option>
          {table.rows.slice(0, 30).map((r, i) => (
            <option value={i} key={i}>
              {i + 1} · {r.join(" / ").slice(0, 65)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid3">
        {(["id", "name", "group"] as const).map((k) => (
          <label key={k}>
            {fieldLabels[k]}
            <select
              value={table.columns[k]}
              onChange={(e) =>
                change({
                  ...table,
                  columns: { ...table.columns, [k]: Number(e.target.value) },
                })
              }
            >
              <option value={-1}>{t("跳过", "Skip")}</option>
              {columns.map((j) => (
                <option key={j} value={j}>
                  {j + 1} · {table.rows[Math.max(table.header, 0)][j]}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="preview">
        {list.slice(0, 5).map((m) => (
          <div key={m.key}>{display(m)}</div>
        ))}
        {!list.length &&
          t(
            "请选择不同的列，至少包含姓名或编号。",
            "Use distinct columns with at least a name or ID.",
          )}
      </div>
      <small>
        {t(
          "更新名单将清除手动分配。如预览里姓名和学号放反了，可点上方「交换学号 / 姓名」。",
          "Updating the roster clears overrides. If ID and Name look swapped, click Swap ID / Name above.",
        )}
      </small>
      <button className="primary" disabled={!list.length} onClick={apply}>
        {t("确认导入", "Import")} · {list.length}
      </button>
    </>
  );
}
