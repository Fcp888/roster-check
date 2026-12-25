import { useEffect, useMemo, useRef, useState } from "react";
import {
  defaults,
  type Checked,
  type LocalFile,
  type Overrides,
  type Rules,
} from "../lib/model";
import {
  members,
  parseText,
  readRoster,
  type Table,
} from "../lib/rosterParser";
import { hashCandidates, ingest, type InputFile } from "../lib/fileChecks";
import { demo } from "../lib/demo";
import { audit } from "../lib/matcher";
import {
  csv,
  download,
  excel,
  groupsByName,
  markdownSummary,
  missingCsvRows,
  plainMissingNames,
  reminder,
  review,
  sheets,
  zip,
} from "../lib/outputs";
import { initialOptions, plan } from "../lib/renamer";

export type Panel =
  "paste" | "map" | "rules" | "edit" | "pack" | "copy" | "reset" | "";

export type CopyMode = "reminder" | "markdown" | "names";

type Session = {
  table?: Table;
  rosterLabel?: string;
  files: LocalFile[];
  skipped: number;
  overrides: Overrides;
  rules: Rules;
  demo: boolean;
};

const initialSession: Session = {
  files: [],
  skipped: 0,
  overrides: {},
  rules: defaults,
  demo: false,
};

export const SAMPLE_PASTE = "2024001 张三 计科1班\n2024002 李四 计科2班";

export function useCheckerSession() {
  const [en, setEn] = useState(false);
  const t = (zh: string, english: string) => (en ? english : zh);

  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-CN";
    document.title = en
      ? "Roster Check · Submission checker"
      : "收件核对台 · Roster Check";
  }, [en]);

  const [session, setSession] = useState<Session>(initialSession);
  const [history, setHistory] = useState<Session[]>([]);
  const [panel, setPanel] = useState<Panel>("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [input, setInput] = useState("");
  const [mapping, setMapping] = useState<Table>();
  const [mappingLabel, setMappingLabel] = useState<string>();
  const [current, setCurrent] = useState<Checked>();
  const [draftRules, setDraftRules] = useState(defaults);
  const [options, setOptions] = useState(initialOptions);
  const [message, setMessage] = useState<string>();
  const [deadline, setDeadline] = useState("");
  const [copyPreview, setCopyPreview] = useState<{
    label: string;
    text: string;
  } | null>(null);
  const [group, setGroup] = useState<string>();
  const [epoch, setEpoch] = useState(0);
  const [tab, setTab] = useState(0);

  const rosterRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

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
  const reminderText = reminder(missing, template, deadline, t);
  const active = !!(table || items.length || skipped);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4800);
    return () => clearTimeout(timer);
  }, [notice]);

  function reconcileGroup(next: Session) {
    if (group === undefined) return;
    const nextKeys = new Set(
      next.table ? members(next.table).map((m) => m.group) : [],
    );
    if (nextKeys.size < 2 || !nextKeys.has(group)) setGroup(undefined);
  }

  function close() {
    setPanel("");
    setCopyPreview(null);
    setMapping(undefined);
    setMappingLabel(undefined);
    setCurrent(undefined);
    setInput("");
  }

  function commit(part: Partial<Session>, resetView = false) {
    const next = { ...session, ...part };
    setHistory([...history.slice(-19), session]);
    setSession(next);
    reconcileGroup(next);
    close();
    if (resetView) {
      setEpoch((e) => e + 1);
      setTab(0);
    }
  }

  function undo() {
    const prev = history.at(-1);
    if (!prev) return;
    setSession(prev);
    setHistory(history.slice(0, -1));
    reconcileGroup(prev);
    setEpoch((e) => e + 1);
    setTab(0);
  }

  async function run(
    action: () => Promise<void>,
    error = t(
      "处理失败，请检查文件权限、格式或可用内存。",
      "Failed. Check access, file format or available memory.",
    ),
  ) {
    setBusy(true);
    setNotice("");
    try {
      await action();
    } catch {
      setNotice(error);
    } finally {
      setBusy(false);
    }
  }

  function importRoster(file?: File) {
    if (!file) return;
    void run(
      async () => {
        setMapping(await readRoster(file));
        setMappingLabel(file.name);
        setPanel("map");
      },
      t(
        "名单无法读取。请确认是 XLSX/XLS/CSV/TXT 文件，或直接粘贴文本。",
        "Cannot read this roster. Check its format (XLSX/XLS/CSV/TXT) or paste text.",
      ),
    );
  }

  function previewPastedRoster() {
    void run(
      async () => {
        setMapping(parseText(input));
        setMappingLabel(undefined);
        setPanel("map");
      },
      t(
        "粘贴内容格式有误。请检查多余引号或空行，每行一人，用空格、逗号或制表符分隔。",
        "Could not parse pasted text. Check quotes or empty rows. Use spaces, tabs or commas.",
      ),
    );
  }

  function openMappingEditor() {
    if (!table) return;
    setMapping(table);
    setMappingLabel(session.rosterLabel);
    setPanel("map");
  }

  function applyMapping() {
    if (!mapping) return;
    const replacingDemo = session.demo && mapping.rows !== table?.rows;
    commit(
      {
        ...(replacingDemo ? { ...initialSession, rules: session.rules } : {}),
        table: mapping,
        rosterLabel: mappingLabel,
        overrides: {},
      },
      true,
    );
  }

  function addFiles(inputs: InputFile[] | Promise<InputFile[]>) {
    void run(async () => {
      const previous = session.demo ? [] : items;
      const batch = await ingest(await inputs, previous.length);
      if (!batch.files.length) {
        if (!batch.skipped) throw Error();
        if (session.demo) {
          setNotice(
            t(
              `未发现可导入文件（已跳过 ${batch.skipped} 个系统或隐藏文件），当前示例数据保持不变。`,
              `No valid files found (${batch.skipped} system or hidden files skipped). Demo data unchanged.`,
            ),
          );
          return;
        }
        return commit({ skipped: skipped + batch.skipped });
      }
      const files = await hashCandidates(
        [...previous, ...batch.files],
        session.rules.sameContent,
      );
      if (session.demo) {
        commit(
          {
            ...initialSession,
            table: undefined,
            rosterLabel: undefined,
            rules: session.rules,
            files,
            skipped: batch.skipped,
          },
          true,
        );
      } else {
        commit({ files, skipped: skipped + batch.skipped });
      }
    });
  }

  function loadDemo() {
    void run(async () => {
      commit(
        {
          ...(await demo(session.rules.sameContent)),
          rosterLabel: undefined,
          overrides: {},
          demo: true,
        },
        true,
      );
    });
  }

  function openRules() {
    setDraftRules(session.rules);
    setPanel("rules");
  }

  function applyRules() {
    if (!draftRules.sameContent || session.rules.sameContent) {
      return commit({ rules: draftRules });
    }
    close();
    void run(async () => {
      commit({
        rules: draftRules,
        files: await hashCandidates(items, draftRules.sameContent),
      });
    });
  }

  function assignFile(key?: string) {
    if (!current) return;
    commit({ overrides: { ...overrides, [current.file.key]: key } });
  }

  function reset() {
    setSession(initialSession);
    setHistory([]);
    setGroup(undefined);
    close();
    setDraftRules(defaults);
    setOptions(initialOptions);
    setMessage(undefined);
    setDeadline("");
    setNotice("");
    setEpoch((e) => e + 1);
    setTab(0);
  }

  const report = () => sheets(data, planned, t);

  function copy(mode: CopyMode = "reminder") {
    const content =
      mode === "markdown"
        ? markdownSummary(data, t)
        : mode === "names"
          ? plainMissingNames(missing, t)
          : reminderText;
    if (!content.trim()) return setPanel("copy");
    void run(
      async () => {
        try {
          await navigator.clipboard.writeText(content);
        } catch (error) {
          setCopyPreview(
            mode === "reminder"
              ? null
              : {
                  label:
                    mode === "markdown"
                      ? t("Markdown 预览", "Markdown preview")
                      : t("未交姓名预览", "Missing names preview"),
                  text: content,
                },
          );
          setPanel("copy");
          throw error;
        }
        close();
        const doneMessage =
          mode === "markdown"
            ? t("Markdown 已复制", "Markdown copied")
            : mode === "names"
              ? t(
                  `已复制 ${missing.length} 位未交姓名`,
                  `Copied ${missing.length} missing names`,
                )
              : t("通知已复制", "Copied");
        setNotice(
          pending
            ? t(
                "已复制 · 还有文件待确认，请核实名单后发送",
                "Copied · Verify pending files before sending",
              )
            : doneMessage,
        );
      },
      t(
        "无法访问剪贴板，请选择预览文本手动复制。",
        "Select the preview and copy manually.",
      ),
    );
  }

  function exportMissingCsv() {
    download(
      new Blob([csv(missingCsvRows(data, t))], {
        type: "text/csv;charset=utf-8",
      }),
      t("未交名单.csv", "Missing.csv"),
    );
  }

  function exportZip() {
    if (!planned.length) return setPanel("pack");
    void run(async () => {
      download(
        await zip(planned, options.report ? report() : undefined),
        "roster-check.zip",
      );
      close();
      setNotice(
        t("已打包", "Packed") + " · " + planned.length + " / " + items.length,
      );
    });
  }

  function exportExcel() {
    void run(async () =>
      download(await excel(report()), t("核对报告.xlsx", "Audit.xlsx")),
    );
  }

  function jumpToReview() {
    setTab(4);
    document
      .querySelector(".results")
      ?.scrollIntoView?.({ behavior: "smooth" });
  }

  return {
    en,
    setEn,
    t,
    session,
    history,
    panel,
    setPanel,
    busy,
    notice,
    input,
    setInput,
    mapping,
    setMapping,
    current,
    setCurrent,
    draftRules,
    setDraftRules,
    options,
    setOptions,
    template,
    setMessage,
    deadline,
    setDeadline,
    reminderText,
    copyPreview,
    group,
    setGroup,
    epoch,
    tab,
    setTab,
    rosterRef,
    filesRef,
    folderRef,
    people,
    data,
    planned,
    groups,
    missing,
    pending,
    active,
    close,
    undo,
    reset,
    importRoster,
    previewPastedRoster,
    openMappingEditor,
    applyMapping,
    addFiles,
    loadDemo,
    openRules,
    applyRules,
    assignFile,
    copy,
    exportMissingCsv,
    exportZip,
    exportExcel,
    jumpToReview,
  };
}

export type CheckerController = ReturnType<typeof useCheckerSession>;
