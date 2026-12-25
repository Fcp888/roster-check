import { ChevronRight, FileSpreadsheet, FolderOpen } from "lucide-react";
import type { Translate } from "../lib/outputs";

export function DropZone({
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
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          e.currentTarget.classList.remove("over");
        }
      }}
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
            ? "XLSX / XLS / CSV / TXT"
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
