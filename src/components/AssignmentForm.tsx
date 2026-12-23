import { FileText } from "lucide-react";
import type { Checked, Member } from "../lib/model";
import { display, type Translate } from "../lib/outputs";

export function AssignmentForm({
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
        <>
          <small>
            {t(
              "疑似候选人（点击直接归属）",
              "Possible matches (click to assign)",
            )}
          </small>
          <div className="candidate-chips">
            {item.candidates.slice(0, 6).map((candidate) => (
              <button
                type="button"
                key={candidate.key}
                onClick={() => assign(candidate.key)}
              >
                {display(candidate)}
              </button>
            ))}
          </div>
        </>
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
        <button type="button" onClick={() => assign()}>
          {t("恢复自动匹配", "Auto-match")}
        </button>
        <button type="button" onClick={() => assign("ignore")}>
          {t("忽略此文件", "Ignore file")}
        </button>
      </div>
    </>
  );
}
