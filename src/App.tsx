import { useEffect, useMemo, useRef, useState } from "react";
import {
  ShieldCheck,
  Undo2,
  RotateCcw,
  Play,
  ClipboardPaste,
  SlidersHorizontal,
  FileSpreadsheet,
  FolderOpen,
  FolderArchive,
  Copy,
  Check,
  Plus,
  LoaderCircle,
  ChevronRight,
} from "lucide-react";
import { Assignment, Drop, Mapping, Modal, Settings } from "./components";
import { Results } from "./Results";
import {
  defaults,
  type LocalFile,
  type Overrides,
  type Rules,
  type Checked,
} from "./lib/model";
import { members, readRoster, parseText, type Table } from "./lib/rosterParser";
import {
  dropped,
  hashCandidates,
  ingest,
  picked,
  type InputFile,
} from "./lib/fileChecks";
import { demo } from "./lib/demo";
import { audit } from "./lib/matcher";
import {
  csv,
  download,
  excel,
  groupsByName,
  markdownSummary,
  missingCsvRows,
  percent,
  reminder,
  review,
  sheets,
  zip,
} from "./lib/outputs";
import { plan, initialOptions } from "./lib/renamer";

type Session = {
  table?: Table;
  files: LocalFile[];
  skipped: number;
  overrides: Overrides;
  rules: Rules;
  demo: boolean;
};
const initial: Session = {
  files: [],
  skipped: 0,
  overrides: {},
  rules: defaults,
  demo: false,
};
type Panel =
  "paste" | "map" | "rules" | "edit" | "pack" | "copy" | "reset" | "";
export default function App() {
  const [en, language] = useState(false);
  const t = (zh: string, english: string) => (en ? english : zh);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-CN";
  }, [en]);
  const [session, set] = useState(initial);
  const [history, save] = useState<Session[]>([]);
  const [panel, show] = useState<Panel>("");
  const [busy, loading] = useState(false);
  const [notice, notify] = useState("");
  const [input, paste] = useState("");
  const [mapping, map] = useState<Table>();
  const [current, select] = useState<Checked>();
  const [rules, configure] = useState(defaults);
  const [options, update] = useState(initialOptions);
  const [message, customize] = useState<string>();
  const [deadline, due] = useState("");
  const [markdownPreview, setMarkdownPreview] = useState("");
  const [group, setGroup] = useState<string>();
  const [epoch, refresh] = useState(0);
  const roster = useRef<HTMLInputElement>(null),
    files = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null);
  const { table, files: items, skipped, overrides } = session;
  const people = useMemo(() => (table ? members(table) : []), [table]);
  const data = useMemo(
    () => audit(people, items, session.rules, overrides),
    [people, items, session.rules, overrides],
  );
  const planned = useMemo(
    () => plan(data, options, session.rules.strategy),
    [data, options, session.rules.strategy],
  );
  const groups = groupsByName(data, t);
  if (group !== undefined && (groups.size < 2 || !groups.has(group)))
    setGroup(undefined);
  const missing = data.people
    .filter((p) => !p.submissions.length)
    .map((p) => p.member);
  const pending = data.files.filter(review).length;
  const template =
    message ??
    t(
      "还有 {count} 位同学未交，请在 {deadline} 前提交，谢谢！\n{list}",
      "{count} submissions missing. Please send your work by {deadline}.\n{list}",
    );
  const text = reminder(missing, template, deadline, t);
  const active = !!(table || items.length || skipped);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(""), 4800);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  function close() {
    show("");
    setMarkdownPreview("");
    map(undefined);
    select(undefined);
    paste("");
  }
  function change(part: Partial<Session>) {
    save([...history.slice(-19), session]);
    set({ ...session, ...part });
    close();
  }
  async function run(
    action: () => Promise<void>,
    error = t(
      "处理失败，请检查文件权限、格式或可用内存。",
      "Failed. Check access, file format or available memory.",
    ),
  ) {
    loading(true);
    notify("");
    try {
      await action();
    } catch {
      notify(error);
    } finally {
      loading(false);
    }
  }
  function importRoster(file?: File) {
    if (file)
      void run(
        async () => {
          map(await readRoster(file));
          show("map");
        },
        t(
          "名单无法读取，请检查格式或粘贴文本。",
          "Cannot read this roster. Check its format or paste text.",
        ),
      );
  }
  function add(inputs: InputFile[] | Promise<InputFile[]>) {
    void run(async () => {
      const previous = session.demo ? [] : items;
      const batch = await ingest(await inputs, previous.length);
      if (!batch.files.length) {
        if (!batch.skipped) throw Error();
        return change({ skipped: skipped + batch.skipped });
      }
      const files = await hashCandidates(
        [...previous, ...batch.files],
        session.rules.sameContent,
      );
      if (session.demo) {
        change({
          ...initial,
          table: undefined,
          rules: session.rules,
          files,
          skipped: batch.skipped,
        });
        refresh(epoch + 1);
      } else change({ files, skipped: skipped + batch.skipped });
    });
  }
  function applyRules() {
    if (!rules.sameContent || session.rules.sameContent)
      return change({ rules });
    close();
    void run(async () => {
      change({ rules, files: await hashCandidates(items, rules.sameContent) });
    });
  }
  function reset() {
    set(initial);
    save([]);
    close();
    configure(defaults);
    update(initialOptions);
    customize(undefined);
    due("");
    notify("");
    refresh(epoch + 1);
  }
  const report = () => sheets(data, planned, t);
  function copy(markdown = false) {
    const content = markdown ? markdownSummary(data, t) : text;
    if (!content.trim()) return show("copy");
    void run(
      async () => {
        try {
          await navigator.clipboard.writeText(content);
        } catch (error) {
          setMarkdownPreview(markdown ? content : "");
          show("copy");
          throw error;
        }
        close();
        notify(
          pending
            ? t(
                "已复制 · 还有文件待确认，请核实名单后发送",
                "Copied · Verify pending files before sending",
              )
            : markdown
              ? t("Markdown 已复制", "Markdown copied")
              : t("通知已复制", "Copied"),
        );
      },
      t(
        "无法访问剪贴板，请选择预览文本手动复制。",
        "Select the preview and copy manually.",
      ),
    );
  }
  function pack() {
    if (!planned.length) return show("pack");
    void run(async () => {
      download(
        await zip(planned, options.report ? report() : undefined),
        "roster-check.zip",
      );
      close();
      notify(
        t("已打包", "Packed") + " · " + planned.length + " / " + items.length,
      );
    });
  }
  const titles = {
    paste: t("粘贴名单", "Paste roster"),
    map: t("确认名单列", "Map columns"),
    rules: t("核对规则", "Check rules"),
    edit: t("文件归属", "File assignment"),
    pack: t("打包重命名文件", "Export renamed files"),
    copy: t("催交通知", "Reminder"),
    reset: t("清空工作台？", "Reset workspace?"),
    "": "",
  };
  const buttons = (
    <>
      <button
        className="plain"
        disabled={!history.length}
        onClick={() => {
          set(history.at(-1)!);
          save(history.slice(0, -1));
          refresh(epoch + 1);
        }}
      >
        <Undo2 />
        {t("撤销", "Undo")}
      </button>
      <button
        className="plain"
        disabled={!active && !history.length}
        onClick={() => show("reset")}
      >
        <RotateCcw />
        {t("重置", "Reset")}
      </button>
    </>
  );
  const addFiles = () => files.current?.click(),
    addFolder = () => folder.current?.click(),
    pickRoster = () => roster.current?.click();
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
              <button aria-pressed={!en} onClick={() => language(false)}>
                中文
              </button>
              <button aria-pressed={en} onClick={() => language(true)}>
                EN
              </button>
            </div>
          </div>
        </div>
      </header>
      <main className="wrap" inert={busy}>
        <input
          type="file"
          ref={roster}
          hidden
          accept=".xlsx,.xls,.csv,.txt"
          onChange={(e) => {
            importRoster(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {[files, folder].map((ref, i) => (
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
              add(picked(e.target.files!));
              e.target.value = "";
            }}
          />
        ))}
        {!active ? (
          <section className="hero">
            <div>
              <h1>{t("收件核对台", "Submission checker")}</h1>
              <p>
                {t(
                  "对照名单核查文件，找出未交、重复和异常项，一键重命名打包。",
                  "Check submissions against a roster, resolve issues and export a renamed ZIP.",
                )}
              </p>
              <div className="actions">
                <button
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      change({
                        ...(await demo(session.rules.sameContent)),
                        overrides: {},
                        demo: true,
                      });
                      refresh(epoch + 1);
                    })
                  }
                >
                  <Play fill="currentColor" />
                  {t("体验示例数据", "Try demo data")}
                </button>
                <small>{t("32 人模拟班级", "32 sample students")}</small>
              </div>
            </div>
            <img className="illustration" src="./folder.svg" alt="" />
          </section>
        ) : (
          <section className="summary card">
            <div className="line">
              <h2>
                {t("收件概览", "Overview")}
                {session.demo && (
                  <span className="tag c1">{t("示例模式", "Demo")}</span>
                )}
              </h2>
              <div className="actions">{buttons}</div>
            </div>
            <div className="metrics">
              {[
                people.length,
                people.length - missing.length,
                missing.length,
                data.people.filter((p) => p.submissions.length > 1).length,
                pending,
              ].map((n, i) => (
                <div key={i}>
                  <small>
                    {
                      [
                        t("名单人数", "Members"),
                        t("已提交", "Received"),
                        t("未交", "Missing"),
                        t("重复提交", "Duplicates"),
                        t("待确认文件", "Review files"),
                      ][i]
                    }
                  </small>
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
            <progress
              max={people.length || 1}
              value={people.length - missing.length}
              aria-label={t("总提交进度", "Overall progress")}
            />
            {groups.size > 1 && (
              <div
                className="group-bars"
                role="group"
                aria-label={t("按分组筛选", "Filter by group")}
              >
                {Array.from(groups, ([key, g]) => (
                  <button
                    key={key}
                    title={g.group}
                    aria-pressed={group === key}
                    onClick={() => setGroup(group === key ? undefined : key)}
                  >
                    <span>{g.group}</span>
                    <progress
                      max={g.total}
                      value={g.received}
                      aria-hidden="true"
                    />
                    <small>
                      {g.received}/{g.total}
                    </small>
                    <strong>{percent(g.rate)}</strong>
                  </button>
                ))}
              </div>
            )}
            {session.demo && (
              <small className="skip">
                {t(
                  "导入自己的名单或文件会退出示例模式，清除示例数据。",
                  "Adding your own roster or files replaces the demo.",
                )}
              </small>
            )}
          </section>
        )}
        <div className="grid2 imports">
          <section className="card">
            <div className="line">
              <h2>
                <span className="step">01</span>
                {t("导入名单", "Roster")}
              </h2>
              <button className="plain" onClick={() => show("paste")}>
                <ClipboardPaste />
                {t("粘贴文本", "Paste text")}
              </button>
            </div>
            {!table ? (
              <Drop
                t={t}
                roster
                open={pickRoster}
                drop={(d) => importRoster(d.files[0])}
              />
            ) : (
              <div className="loaded">
                <FileSpreadsheet />
                <button
                  className="plain"
                  onClick={() => {
                    map(table);
                    show("map");
                  }}
                >
                  {people.length} {t("人 · 调整列", "members · Columns")}
                  <ChevronRight />
                </button>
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
              <button
                className="plain"
                onClick={() => {
                  configure(session.rules);
                  show("rules");
                }}
              >
                <SlidersHorizontal />
                {t("核对规则", "Rules")}
              </button>
            </div>
            {!items.length ? (
              <Drop
                t={t}
                open={addFiles}
                folder={addFolder}
                drop={(d) => add(dropped(d))}
              />
            ) : (
              <div
                className="loaded"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  add(dropped(e.dataTransfer));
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
        {!active && history.length > 0 && (
          <div className="actions">{buttons}</div>
        )}
        <Results
          key={epoch}
          t={t}
          data={data}
          groups={groups}
          group={group}
          setGroup={setGroup}
          edit={(f) => {
            select(f);
            show("edit");
          }}
          copy={() => copy()}
          pack={pack}
          settings={show}
          xlsx={() =>
            run(async () =>
              download(await excel(report()), t("核对报告.xlsx", "Audit.xlsx")),
            )
          }
        />
        <footer>
          <ShieldCheck />
          {t(
            "文件仅在当前浏览器内处理，刷新或关闭页面后清空。",
            "Everything stays in this tab. Reload or close it to clear your work.",
          )}
        </footer>
      </main>
      {panel && (
        <Modal
          title={titles[panel]}
          close={() => {
            if (!busy) close();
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
                <button className="primary" onClick={reset}>
                  {t("确认清空", "Clear session")}
                </button>
              </>
            )}
            {panel === "paste" && (
              <>
                <textarea
                  autoFocus
                  rows={8}
                  placeholder={"2024001 张三 计科1班\n2024002 李四 计科2班"}
                  value={input}
                  onChange={(e) => paste(e.target.value)}
                />
                <small>
                  {t(
                    "每人一行，可用空格、逗号或制表符分隔。",
                    "One member per line. Separate fields with spaces, tabs or commas.",
                  )}
                </small>
                <button
                  className="primary"
                  disabled={!input.trim()}
                  onClick={() =>
                    run(async () => {
                      map(parseText(input));
                      show("map");
                    })
                  }
                >
                  {t("预览名单", "Preview")}
                </button>
              </>
            )}
            {panel === "map" && mapping && (
              <Mapping
                table={mapping}
                change={map}
                t={t}
                apply={() => {
                  change({
                    ...(session.demo && mapping.rows !== table?.rows
                      ? { ...initial, rules: session.rules }
                      : {}),
                    table: mapping,
                    overrides: {},
                  });
                  refresh(epoch + 1);
                }}
              />
            )}
            {panel === "rules" && (
              <>
                <Settings rules={rules} change={configure} t={t} />
                <button
                  className="primary"
                  disabled={!!rules.max && rules.max < rules.min}
                  onClick={applyRules}
                >
                  {t("应用规则", "Apply rules")}
                </button>
              </>
            )}
            {panel === "edit" && current && (
              <Assignment
                item={current}
                people={people}
                t={t}
                assign={(key) =>
                  change({
                    overrides: { ...overrides, [current.file.key]: key },
                  })
                }
              />
            )}
            {panel === "copy" && (
              <>
                {!!pending && (
                  <p className="warning">
                    {t(
                      "还有文件待确认，未交名单可能变化。",
                      "Pending files may change the missing list.",
                    )}
                  </p>
                )}
                {!!missing.length && (
                  <>
                    <label>
                      {t("通知模板", "Template")}
                      <textarea
                        rows={3}
                        value={template}
                        onChange={(e) => customize(e.target.value)}
                      />
                    </label>
                    <small>{"{count}  {deadline}  {list}"}</small>
                    <label>
                      {t("截止时间", "Deadline")}
                      <input
                        value={deadline}
                        onChange={(e) => due(e.target.value)}
                      />
                    </label>
                    <textarea
                      readOnly
                      value={text}
                      rows={6}
                      aria-label="Preview"
                      onFocus={(e) => e.target.select()}
                    />
                    <button
                      className="primary"
                      disabled={!text.trim()}
                      onClick={() => copy()}
                    >
                      <Copy />
                      {t("复制通知", "Copy message")}
                    </button>
                  </>
                )}
                <div className="actions report-actions">
                  <button onClick={() => copy(true)}>
                    <Copy />
                    {t("复制 Markdown", "Copy Markdown")}
                  </button>
                  <button
                    disabled={!missing.length}
                    onClick={() =>
                      download(
                        new Blob([csv(missingCsvRows(data, t))], {
                          type: "text/csv;charset=utf-8",
                        }),
                        t("未交名单.csv", "Missing.csv"),
                      )
                    }
                  >
                    <FileSpreadsheet />
                    {t("未交 CSV", "Missing CSV")}
                  </button>
                </div>
                {markdownPreview && (
                  <label>
                    {t("Markdown 预览", "Markdown preview")}
                    <textarea
                      readOnly
                      value={markdownPreview}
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
                    value={options.template}
                    onChange={(e) =>
                      update({ ...options, template: e.target.value })
                    }
                  />
                </label>
                <small>{"{id}  {name}  {group}  {orig}  {seq}  {ext}"}</small>
                {(["group", "report", "includeIssues"] as const).map((k, i) => (
                  <label className="check" key={k}>
                    <input
                      type="checkbox"
                      checked={options[k]}
                      onChange={(e) =>
                        update({ ...options, [k]: e.target.checked })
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
                  · {session.rules.strategy}
                </small>
                <div className="preview">
                  {planned.map((p) => (
                    <div key={p.path}>
                      <Check /> {p.path}
                    </div>
                  ))}
                  {!planned.length && t("没有可打包的文件", "Nothing eligible")}
                </div>
                <button
                  className="primary"
                  disabled={!planned.length}
                  onClick={pack}
                >
                  <FolderArchive />
                  {t("下载 ZIP", "Download ZIP")} · {planned.length}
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
      )}
      {busy && (
        <div className="busy">
          <LoaderCircle />
          {t("处理中…", "Working…")}
        </div>
      )}
      {!panel && notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
