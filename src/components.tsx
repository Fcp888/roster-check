import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  X,
  FileSpreadsheet,
  FolderOpen,
  ChevronRight,
  FileText,
} from "lucide-react";
import { presets, type Rules, type Checked, type Member } from "./lib/model";
import { members, type Table } from "./lib/rosterParser";
import { display, type Translate } from "./lib/outputs";
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inside">
        <div className="line">
          <h2>{title}</h2>
          <button aria-label="Close" className="plain" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Drop({
  roster = false,
  open,
  folder,
  drop,
  t,
}: {
  roster?: boolean;
  open: () => void;
  folder?: () => void;
  drop: (data: DataTransfer) => void;
  t: Translate;
}) {
  return (
    <div
      className={"drop " + (roster ? "green" : "blue")}
      onDragOver={(e) => {
        e.preventDefault();
        e.currentTarget.classList.add("over");
      }}
      onDragLeave={(e) => e.currentTarget.classList.remove("over")}
      onDrop={(e) => {
        e.preventDefault();
        e.currentTarget.classList.remove("over");
        drop(e.dataTransfer);
      }}
    >
      <button className="target" onClick={open}>
        <span className="symbol">
          {roster ? <FileSpreadsheet /> : <FolderOpen />}
        </span>
        <strong>
          {roster
            ? t("拖放名单到这里，或", "Drop a roster or ")
            : t("拖放文件或文件夹，或", "Drop files or folders, or ")}
          <b>
            {roster ? t("选择名单", "browse") : t("选择文件", "browse files")}
          </b>
        </strong>
        <small>
          {roster
            ? "XLSX  /  XLS  /  CSV  /  TXT"
            : t(
                "支持多选，自动读取子文件夹",
                "Select multiple files and nested folders",
              )}
        </small>
      </button>
      {folder && (
        <button className="folder plain" onClick={folder}>
          {t("选择文件夹", "Choose folder")}
          <ChevronRight />
        </button>
      )}
    </div>
  );
}
export function Mapping({
  table,
  change,
  apply,
  t,
}: {
  table: Table;
  change: (x: Table) => void;
  apply: () => void;
  t: Translate;
}) {
  const list = members(table);
  const columns = Array.from({ length: table.width }, (_, i) => i);
  return (
    <>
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
        {(["id", "name", "group"] as const).map((k, i) => (
          <label key={k}>
            {
              [
                t("学号 / 编号", "ID"),
                t("姓名", "Name"),
                t("班级 / 部门", "Group"),
              ][i]
            }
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
          "更新名单将清除手动分配。重复编号或同名请核对。",
          "Updating the roster clears overrides. Check repeated IDs and names.",
        )}
      </small>
      <button className="primary" disabled={!list.length} onClick={apply}>
        {t("确认导入", "Import")} · {list.length}
      </button>
    </>
  );
}
export function Settings({
  rules: r,
  change,
  t,
}: {
  rules: Rules;
  change: (r: Rules) => void;
  t: Translate;
}) {
  const [extensions, setExtensions] = useState(r.allowed.join(", "));
  const update = (patch: Partial<Rules>) => change({ ...r, ...patch });
  return (
    <>
      <label>
        {t("允许的扩展名 · 留空不限", "Allowed extensions · blank allows all")}
        <input
          value={extensions}
          placeholder="pdf, docx"
          onChange={(e) => {
            setExtensions(e.target.value);
            update({
              allowed: e.target.value
                .toLowerCase()
                .split(/[\s,.，;]+/)
                .filter(Boolean),
            });
          }}
        />
      </label>
      <div className="actions">
        {Object.values(presets).map((allowed, i) => (
          <button
            key={i}
            onClick={() => {
              setExtensions(allowed.join(", "));
              update({ allowed });
            }}
          >
            {
              [
                t("文档", "Docs"),
                t("图片", "Images"),
                t("压缩包", "Archives"),
                t("表格", "Sheets"),
              ][i]
            }
          </button>
        ))}
      </div>
      <div className="grid2">
        {(["min", "max"] as const).map((k, i) => (
          <label key={k}>
            {i
              ? t("最大 MB · 0 不限", "Max MB · 0 unlimited")
              : t("最小 MB", "Min MB")}
            <input
              type="number"
              step="any"
              min="0"
              defaultValue={r[k] / 1e6}
              onChange={(e) =>
                update({ [k]: Math.max(0, Number(e.target.value) || 0) * 1e6 })
              }
            />
          </label>
        ))}
      </div>
      <label>
        {t("文件名须包含", "Filename must contain")}
        <select
          value={r.naming}
          onChange={(e) =>
            update({ naming: e.target.value as Rules["naming"] })
          }
        >
          {["any", "id", "name", "both"].map((k, i) => (
            <option key={k} value={k}>
              {
                [
                  t("不限", "No requirement"),
                  t("编号", "ID"),
                  t("姓名", "Name"),
                  t("编号和姓名", "ID and name"),
                ][i]
              }
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("重复提交打包策略", "Duplicate handling")}
        <select
          value={r.strategy}
          onChange={(e) =>
            update({ strategy: e.target.value as Rules["strategy"] })
          }
        >
          <option value="keep-latest">{t("保留最新", "Keep latest")}</option>
          <option value="keep-largest">{t("保留最大", "Keep largest")}</option>
          <option value="keep-all-numbered">
            {t("全部保留并编号", "Keep all, numbered")}
          </option>
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={r.magic}
          onChange={(e) => update({ magic: e.target.checked })}
        />
        {t("核对文件头与扩展名", "Check file signatures")}
      </label>
      <small>
        {t(
          "仅做初筛。DOCX、XLSX 和 ZIP 共享文件头，无法判断内容是否损坏。",
          "A quick screen. DOCX, XLSX and ZIP share signatures. This cannot verify content integrity.",
        )}
      </small>
      <label className="check">
        <input
          type="checkbox"
          name="sameContent"
          checked={r.sameContent}
          onChange={(e) => update({ sameContent: e.target.checked })}
        />
        {t("检查相同内容", "Check for same content")} (SHA-256)
      </label>
      <small>
        {t(
          "仅在本地比对大小相同的非空文件。大批量导入时可关闭。",
          "Only non-empty files of equal size are compared locally. Turn off for large batches.",
        )}
      </small>
    </>
  );
}
export function Assignment({
  item,
  people,
  assign,
  t,
}: {
  item: Checked;
  people: Member[];
  assign: (key?: string) => void;
  t: Translate;
}) {
  const file = item.file;
  return (
    <>
      <div className="preview">
        <FileText /> {file.path}
        <br />
        {file.size.toLocaleString()} bytes ·{" "}
        {new Date(file.modified).toLocaleString()}
      </div>
      {!!item.candidates.length && !item.member && (
        <small>
          {t("可能是", "Possible matches")} ·{" "}
          {item.candidates.slice(0, 6).map(display).join(" / ")}
        </small>
      )}
      <label>
        {t("指定成员", "Assign member")}
        <select
          value={item.member?.key ?? ""}
          onChange={(e) => assign(e.target.value)}
        >
          <option value="" disabled>
            {t("请选择", "Select a member")}
          </option>
          {people.map((m) => (
            <option key={m.key} value={m.key}>
              {display(m)} · #{m.key}
            </option>
          ))}
        </select>
      </label>
      <div className="actions">
        <button onClick={() => assign()}>
          {t("恢复自动匹配", "Auto-match")}
        </button>
        <button onClick={() => assign("ignore")}>
          {t("忽略此文件", "Ignore file")}
        </button>
      </div>
    </>
  );
}
