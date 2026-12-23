import { Check, Copy, FileSpreadsheet, FolderArchive } from "lucide-react";
import { AssignmentForm } from "./AssignmentForm";
import { ColumnMapper } from "./ColumnMapper";
import { Modal } from "./Modal";
import { RulesForm } from "./RulesForm";
import {
  SAMPLE_PASTE,
  type CheckerController,
} from "../hooks/useCheckerSession";

export function WorkspacePanels({ c }: { c: CheckerController }) {
  const { t, panel, busy, notice } = c;
  if (!panel) return null;

  const titles = {
    paste: t("粘贴名单", "Paste roster"),
    map: t("确认名单列", "Map columns"),
    rules: t("核对规则", "Check rules"),
    edit: t("文件归属", "File assignment"),
    pack: t("打包重命名文件", "Export renamed files"),
    copy: t("催交通知", "Reminder"),
    reset: t("清空工作台？", "Reset workspace?"),
  };

  return (
    <Modal
      title={titles[panel]}
      closeLabel={t("关闭", "Close")}
      busy={busy}
      close={() => {
        if (!busy) c.close();
      }}
    >
      <fieldset disabled={busy}>
        {panel === "reset" && (
          <>
            <p>
              {t(
                "将清除名单、文件、模板和撤销记录，原始文件不受影响。",
                "Clear roster, files, templates and history. Originals stay unchanged.",
              )}
            </p>
            <button className="primary" onClick={c.reset}>
              {t("确认清空", "Clear session")}
            </button>
          </>
        )}
        {panel === "paste" && (
          <>
            <textarea
              autoFocus
              rows={8}
              placeholder={SAMPLE_PASTE}
              value={c.input}
              onChange={(e) => c.setInput(e.target.value)}
            />
            <div className="map-bar">
              <small>
                {t(
                  "每人一行，可用空格、逗号或制表符分隔。",
                  "One member per line. Separate fields with spaces, tabs or commas.",
                )}
              </small>
              <button type="button" onClick={() => c.setInput(SAMPLE_PASTE)}>
                {t("填入示例", "Insert sample")}
              </button>
            </div>
            <button
              className="primary"
              disabled={!c.input.trim()}
              onClick={c.previewPastedRoster}
            >
              {t("预览名单", "Preview")}
            </button>
          </>
        )}
        {panel === "map" && c.mapping && (
          <ColumnMapper
            table={c.mapping}
            change={c.setMapping}
            t={t}
            apply={c.applyMapping}
          />
        )}
        {panel === "rules" && (
          <>
            <RulesForm rules={c.draftRules} change={c.setDraftRules} t={t} />
            <button
              className="primary"
              disabled={
                !!c.draftRules.max && c.draftRules.max < c.draftRules.min
              }
              onClick={c.applyRules}
            >
              {t("应用规则", "Apply rules")}
            </button>
          </>
        )}
        {panel === "edit" && c.current && (
          <AssignmentForm
            item={c.current}
            people={c.people}
            t={t}
            assign={c.assignFile}
          />
        )}
        {panel === "copy" && (
          <>
            {!!c.pending && (
              <p className="warning">
                {t(
                  "还有文件待确认，未交名单可能变化。",
                  "Pending files may change the missing list.",
                )}
              </p>
            )}
            {!!c.missing.length && (
              <>
                <label>
                  {t("通知模板", "Template")}
                  <textarea
                    rows={3}
                    value={c.template}
                    onChange={(e) => c.setMessage(e.target.value)}
                  />
                </label>
                <small>{"{count}  {deadline}  {list}"}</small>
                <label>
                  {t("截止时间", "Deadline")}
                  <input
                    value={c.deadline}
                    onChange={(e) => c.setDeadline(e.target.value)}
                  />
                </label>
                <textarea
                  readOnly
                  value={c.reminderText}
                  rows={6}
                  aria-label="Preview"
                  onFocus={(e) => e.target.select()}
                />
                <button
                  className="primary"
                  disabled={!c.reminderText.trim()}
                  onClick={() => c.copy("reminder")}
                >
                  <Copy />
                  {t("复制通知", "Copy message")}
                </button>
              </>
            )}
            <div className="actions report-actions">
              <button onClick={() => c.copy("markdown")}>
                <Copy />
                {t("复制 Markdown", "Copy Markdown")}
              </button>
              <button disabled={!c.missing.length} onClick={c.exportMissingCsv}>
                <FileSpreadsheet />
                {t("未交 CSV", "Missing CSV")}
              </button>
              <button
                disabled={!c.missing.length}
                onClick={() => c.copy("names")}
              >
                <Copy />
                {t("仅复制未交姓名", "Copy names only")}
              </button>
            </div>
            {c.copyPreview && (
              <label>
                {c.copyPreview.label}
                <textarea
                  readOnly
                  value={c.copyPreview.text}
                  rows={8}
                  onFocus={(e) => e.target.select()}
                />
              </label>
            )}
          </>
        )}
        {panel === "pack" && (
          <>
            <label>
              {t("文件名模板", "Filename template")}
              <input
                value={c.options.template}
                onChange={(e) =>
                  c.setOptions({ ...c.options, template: e.target.value })
                }
              />
            </label>
            <small>{"{id}  {name}  {group}  {orig}  {seq}  {ext}"}</small>
            {(["group", "report", "includeIssues"] as const).map((k, i) => (
              <label className="check" key={k}>
                <input
                  type="checkbox"
                  checked={c.options[k]}
                  onChange={(e) =>
                    c.setOptions({ ...c.options, [k]: e.target.checked })
                  }
                />
                {
                  [
                    t("按班级 / 部门分文件夹", "Group into subfolders"),
                    t("附带核对报告.csv", "Include 核对报告.csv"),
                    t(
                      "也打包格式、大小或命名异常的文件",
                      "Include files with format, size or naming issues",
                    ),
                  ][i]
                }
              </label>
            ))}
            <small>
              {t(
                "仅打包已分配的可读文件。重复策略",
                "Assigned readable files only. Duplicates",
              )}{" "}
              · {c.session.rules.strategy}
            </small>
            <div className="preview">
              {c.planned.map((p) => (
                <div key={p.path}>
                  <Check /> {p.path}
                </div>
              ))}
              {!c.planned.length && t("没有可打包的文件", "Nothing eligible")}
            </div>
            <button
              className="primary"
              disabled={!c.planned.length}
              onClick={c.exportZip}
            >
              <FolderArchive />
              {t("下载 ZIP", "Download ZIP")} · {c.planned.length}
            </button>
          </>
        )}
        {notice && (
          <div role="status" className="warning">
            {notice}
          </div>
        )}
      </fieldset>
    </Modal>
  );
}
