import {
  ChevronRight,
  ClipboardPaste,
  FileSpreadsheet,
  FolderOpen,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { dropped } from "../lib/fileChecks";
import type { CheckerController } from "../hooks/useCheckerSession";

export function ImportCards({ c }: { c: CheckerController }) {
  const { t, session, people } = c;
  const { table, files: items, skipped, rosterLabel } = session;
  const addFiles = () => c.filesRef.current?.click();
  const addFolder = () => c.folderRef.current?.click();
  const pickRoster = () => c.rosterRef.current?.click();
  const rosterSource = session.demo
    ? t("示例班级", "Sample class")
    : rosterLabel || t("已粘贴文本", "Pasted text");

  return (
    <div className="grid2 imports">
      <section className="card">
        <div className="line">
          <h2>
            <span className="step">01</span>
            {t("导入名单", "Roster")}
          </h2>
          <button className="plain" onClick={() => c.setPanel("paste")}>
            <ClipboardPaste />
            {t("粘贴文本", "Paste text")}
          </button>
        </div>
        {!table ? (
          <DropZone
            t={t}
            roster
            open={pickRoster}
            drop={(d) => c.importRoster(d.files[0])}
          />
        ) : (
          <div className="loaded">
            <FileSpreadsheet />
            <div className="loaded-info">
              <button className="plain" onClick={c.openMappingEditor}>
                {people.length} {t("人 · 调整列", "members · Columns")}
                <ChevronRight />
              </button>
              <small title={rosterSource}>{rosterSource}</small>
            </div>
            <button onClick={pickRoster}>{t("替换", "Replace")}</button>
          </div>
        )}
      </section>
      <section className="card">
        <div className="line">
          <h2>
            <span className="step">02</span>
            {t("添加收件文件", "Submissions")}
          </h2>
          <button className="plain" onClick={c.openRules}>
            <SlidersHorizontal />
            {t("核对规则", "Rules")}
          </button>
        </div>
        {!items.length ? (
          <DropZone
            t={t}
            open={addFiles}
            folder={addFolder}
            drop={(d) => c.addFiles(dropped(d))}
          />
        ) : (
          <div
            className="loaded"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              c.addFiles(dropped(e.dataTransfer));
            }}
          >
            <FolderOpen />
            <strong>
              {items.length} {t("份文件", "files")}
            </strong>
            <button onClick={addFiles}>
              <Plus />
              {t("文件", "Files")}
            </button>
            <button onClick={addFolder}>{t("文件夹", "Folder")}</button>
          </div>
        )}
        {!!skipped && (
          <small className="skip">
            {t("已跳过系统及临时文件", "Junk files skipped")} · {skipped}
          </small>
        )}
      </section>
    </div>
  );
}
