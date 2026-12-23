import { LoaderCircle, ShieldCheck } from "lucide-react";
import { ImportCards } from "./components/ImportCards";
import { OverviewCard } from "./components/OverviewCard";
import { ResultsSection } from "./components/ResultsSection";
import { WorkspacePanels } from "./components/WorkspacePanels";
import { useCheckerSession } from "./hooks/useCheckerSession";
import { picked } from "./lib/fileChecks";

export default function App() {
  const c = useCheckerSession();
  const { t } = c;

  return (
    <>
      <header>
        <div className="wrap line">
          <div className="brand">
            <img src="./mark.svg" alt="" />
            Roster Check
          </div>
          <div className="actions">
            <span className="privacy">
              <ShieldCheck />
              {t("本地处理 · 零上传", "Local only · Zero uploads")}
            </span>
            <div className="lang">
              <button aria-pressed={!c.en} onClick={() => c.setEn(false)}>
                中文
              </button>
              <button aria-pressed={c.en} onClick={() => c.setEn(true)}>
                EN
              </button>
            </div>
          </div>
        </div>
      </header>
      <main className="wrap" inert={c.busy}>
        <input
          type="file"
          ref={c.rosterRef}
          hidden
          accept=".xlsx,.xls,.csv,.txt"
          onChange={(e) => {
            c.importRoster(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {[c.filesRef, c.folderRef].map((ref, i) => (
          <input
            key={i}
            ref={(node) => {
              ref.current = node;
              if (i) node?.setAttribute("webkitdirectory", "");
            }}
            hidden
            type="file"
            multiple
            onChange={(e) => {
              c.addFiles(picked(e.target.files!));
              e.target.value = "";
            }}
          />
        ))}
        <OverviewCard c={c} />
        <ImportCards c={c} />
        <ResultsSection
          key={c.epoch}
          t={t}
          data={c.data}
          groups={c.groups}
          group={c.group}
          setGroup={c.setGroup}
          tab={c.tab}
          setTab={c.setTab}
          edit={(f) => {
            c.setCurrent(f);
            c.setPanel("edit");
          }}
          copy={() => c.copy("reminder")}
          pack={c.exportZip}
          settings={c.setPanel}
          xlsx={c.exportExcel}
        />
        <footer>
          <ShieldCheck />
          {t(
            "文件仅在当前浏览器内处理，刷新或关闭页面后清空。",
            "Everything stays in this tab. Reload or close it to clear your work.",
          )}
        </footer>
      </main>
      <WorkspacePanels c={c} />
      {c.busy && (
        <div className="busy">
          <LoaderCircle />
          {t("处理中…", "Working…")}
        </div>
      )}
      {!c.panel && c.notice && (
        <div className="toast" role="status">
          {c.notice}
        </div>
      )}
    </>
  );
}
