import { useState } from "react";
import { presets, type Rules } from "../lib/model";
import type { Translate } from "../lib/outputs";

function sameList(a: string[], b: string[]) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function RulesForm({
  rules: r,
  change,
  t,
}: {
  rules: Rules;
  change: (next: Rules) => void;
  t: Translate;
}) {
  const [extensions, setExtensions] = useState(r.allowed.join(", "));
  const update = (patch: Partial<Rules>) => change({ ...r, ...patch });
  const presetItems = [
    { label: t("文档", "Docs"), value: presets.docs },
    { label: t("图片", "Images"), value: presets.images },
    { label: t("压缩包", "Archives"), value: presets.archives },
    { label: t("表格", "Sheets"), value: presets.sheets },
  ];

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
                .split(/[\s,.，;；、]+/)
                .filter(Boolean),
            });
          }}
        />
      </label>
      <div className="actions">
        {presetItems.map((preset) => (
          <button
            type="button"
            key={preset.label}
            className={
              sameList(r.allowed, preset.value) ? "preset-active" : undefined
            }
            onClick={() => {
              setExtensions(preset.value.join(", "));
              update({ allowed: preset.value });
            }}
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          className={!r.allowed.length ? "preset-active" : undefined}
          onClick={() => {
            setExtensions("");
            update({ allowed: [] });
          }}
        >
          {t("不限", "Any")}
        </button>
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
