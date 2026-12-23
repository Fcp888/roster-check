<p align="center"><img src="public/folder.svg" width="288" alt="Roster Check"></p>

# Roster Check · 收件核对台

[![CI](https://github.com/Fcp888/roster-check/actions/workflows/deploy-pages.yml/badge.svg?branch=main)](https://github.com/Fcp888/roster-check/actions/workflows/deploy-pages.yml)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Open-007f64)](https://fcp888.github.io/roster-check/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Turn a folder of messy submissions into a missing list, a reminder and a clean ZIP.** Everything runs in your browser. Originals stay untouched.

**一份名单，一堆文件，谁还没交？** 本地核对、生成催交通知、批量重命名打包，原文件保持不变。

[在线体验 / Live Demo](https://fcp888.github.io/roster-check/) · [English](#english) · [中文](#中文) · [Development / 本地开发](#development) · [MIT](LICENSE)

![Roster Check demo / 示例核对结果](docs/demo.png)

## English

Open the app and click **体验示例数据** or switch to **EN → Try demo data**. The included class has 32 fictional people. You'll find 8 missing submissions, 2 duplicate submitters, 2 files to review and 3 unmatched files. Try assigning `唐浩宇.pdf` to 唐皓宇 and undoing it.

### What it handles

| Stage | Inputs and decisions | Result |
| --- | --- | --- |
| Roster | XLSX/XLS first worksheet, CSV, TXT or pasted rows | Header detection, editable ID/name/group columns and a sample preview |
| Collection | Drop folders recursively, pick a folder or select many files | Relative paths and timestamps, with a count of skipped system and Office files |
| Matching | ID, then name, in the filename or immediate parent | Separate queues for conflicts, similar names and outsiders |
| Quality | Document, image, archive, spreadsheet or custom extensions, size in MB, required name/ID, signatures | Searchable flags, including empty and unreadable files |
| Follow-up | Grouped @mentions and editable deadline | Plain text reminder, missing-only CSV or Markdown report |
| Handoff | Latest, largest or all duplicates | Renamed ZIP with optional group folders and member CSV, plus a four-sheet Excel audit |

### Check a collection

1. Import the roster and verify the detected columns (use **Swap ID / Name** if reversed; encoding and duplicate-column hints appear inline). Keep IDs as text in Excel to protect leading zeros. Pasted rows like `2024001 张三 计科1班` work (**Insert sample** fills an example). Use tabs or CSV for multi-word fields.
2. Set **Rules** and add submissions. Documents are the default. An empty allowlist permits any extension. Adding your own data replaces the demo.
3. Review **Review**, **Unmatched** and **Issues**. Click a file to assign, ignore or restore automatic matching. Undo keeps up to 20 session changes. Reset clears the session.
4. Open the arrow beside **Reminder** to edit `{count}`, `{deadline}` and `{list}`, download **Missing CSV** (UTF-8 BOM with spreadsheet formula escaping), **Copy names only** for plain group notices, or **Copy Markdown** for totals, group progress and grouped missing names. The main button copies the reminder. Check pending matches before sending. Plain text mentions may not notify recipients.
5. Use the arrow beside **Export ZIP** to preview names. The main button downloads the selected copies. **Excel** exports Summary, Members, File issues and **By group** with completion rates.

### Reading the results

- With two or more groups, click an **Overview** bar or choose a group in **Results**. Click the same bar again to clear it. Tab counts reflect the group before search. Review files appear in each candidate’s group. Choose **All groups** to see unmatched and ignored files. Reminders and exports always cover the full roster.
- **Same content** flags byte-identical files even when their names or owners differ. Open **Issues** and search for a group ID such as `C001` to see the matching files. Excel uses the same IDs. Review each match before drawing conclusions. This warning alone keeps files eligible for ZIP export.
- **Rules → Check for same content** is on by default. The browser uses Web Crypto (SHA-256) locally on HTTPS or localhost, reading only non-empty files that share a size, one at a time. Turn it off before a large import to skip hashing. **Content unchecked** means a comparison could not run.
- **Received** counts people with at least one assigned file, including invalid files. **Missing** counts those with none. Duplicates count people. Review, unmatched and issues count files and may overlap. All combines members and unresolved files. Searching or filtering only affects the view.
- A unique ID resolves a shared name. Duplicate ID hits, contradictory evidence and multiple names go to review. Unicode compatibility forms, case and invisible characters are normalized. Similar spellings and common lookalikes only suggest candidates. Always review short names, reused IDs and generic parent folders.
- The ZIP excludes unassigned, ignored and unreadable files. Files with size, format or naming issues are opt-in. Filtering comes before duplicate selection so an empty newer copy cannot replace a valid older one. Ties use timestamp, size, path and input key. Source timestamps may reflect download time.
- `{id}_{name}.{ext}` is the default. `{group}`, `{orig}` (original stem) and `{seq}` (one-based within a member) also work. The original extension is retained. Windows-reserved names and punctuation are sanitized. Case-insensitive collisions get `_2`, `_3`, etc.

### Privacy and limits

The production page loads same-origin static assets, including preloaded SheetJS and JSZip modules. There are no application APIs, uploads, telemetry, remote fonts or persistent browser storage. A build-time content security policy sets `connect-src 'none'`. A public static host still sees normal page requests. Serve the build on localhost for an isolated workflow. Downloads and copied text can contain personal information, including the optional CSV in the ZIP.

Signature screening reads up to 16 bytes. DOCX, XLSX and ZIP share container signatures. A passing header cannot establish integrity or safety. The app checks submitted archives as files without extracting them. Use trusted rosters. Large workbooks or ZIPs can exhaust tab memory. Folder APIs vary by browser. Use recent desktop Chrome or Edge for recursive drop. Clipboard access needs HTTPS or localhost, with manual copying available in the dialog.

## 中文

**体验示例数据** 会载入 32 人的虚构班级。8 人未交、2 人重复提交、2 份文件待确认、3 份名单外文件。可以把 `唐浩宇.pdf` 手动分给唐皓宇，再点撤销，观察统计变化。

| 环节 | 功能 |
| --- | --- |
| 导入名单 | Excel 首张表、CSV、TXT 或粘贴文本，识别表头，手动指定编号、姓名、班级或部门 |
| 添加文件 | 多选、选择文件夹或递归拖放，自动跳过系统文件和 Office 锁文件并计数 |
| 核对归属 | 优先识别文件名和直属文件夹中的编号，再看姓名。同名、冲突和近似匹配可人工处理 |
| 规则 | 文档、图片、压缩包、表格及自定义扩展名，大小、文件命名、空文件与文件头检查 |
| 催交 | 按组生成 @ 名单，编辑截止时间和通知模板，一键复制 |
| 归档 | 重命名 ZIP、可选分组目录及核对报告 CSV。Excel 包含汇总、成员明细、文件核查和带提交率的分组统计 |

### 使用步骤

1. 导入名单，预览并确认列（支持一键「交换学号 / 姓名」，自动提示表头识别结果、重复选列与疑似乱码）。学号建议在 Excel 中存为文本，避免丢失前导零。粘贴时每行一人，例如 `2024001 张三 计科1班`（可点「填入示例」）。字段内有空格时用制表符或 CSV。导入自己的数据会清空示例。
2. 打开「核对规则」，默认允许文档，扩展名留空表示不限。拖入收件目录或选择多个文件。
3. 先处理「待人工确认」「名单外」「文件异常」。点击文件可指定成员、忽略、恢复自动匹配。支持撤销最近 20 次数据操作，重置会清除当前会话。
4. 点「复制催交通知」旁的箭头，可编辑模板（`{count}`、`{deadline}`、`{list}`）、下载「未交 CSV」（含 UTF-8 BOM 和公式转义）、「仅复制未交姓名」，或「复制 Markdown」获取汇总、分组进度和各组未交名单。主按钮直接复制通知。发送前核对待确认文件，纯文本 @ 不保证触发群聊提醒。
5. 点「打包 ZIP」旁的箭头预览文件名。默认 `{id}_{name}.{ext}`，另支持 `{group}`、`{orig}`（原文件名去掉扩展名）和 `{seq}`（每人从 1 开始）。保留原扩展名，清理 Windows 非法字符和设备名，重名自动追加 `_2`、`_3`。主按钮直接打包。可选择最新、最大或保留全部。

### 核对口径与隐私

- 有两个及以上分组时，点击「收件概览」中的进度条或在「核对结果」选择分组，再点同一进度条取消筛选。标签数字按所选分组统计，不随搜索变化。待确认文件列在每个候选人所在组，选择「全部分组」可查看名单外和已忽略文件。通知和导出始终覆盖全部分组。
- 「相同内容」标出字节完全一致的文件，即使文件名或提交人不同。在「文件异常」中搜索组号（如 `C001`）可查看同组文件，Excel 也会列出对应组号。请人工核实原因，仅有此提示的文件仍可打包。
- 「核对规则 → 检查相同内容」默认开启。在 HTTPS 或 localhost 下，浏览器通过 Web Crypto 在本地逐个计算 SHA-256，仅比对大小相同的非空文件。大批量导入前可关闭。无法完成检查时会显示「内容未比对」。
- 已提交、未交、重复提交按人数统计。已分配的异常文件也算收到。待确认、名单外和异常按文件计数，可能重叠。「全部」列出成员和未分配文件。筛选仅影响显示。
- 唯一编号可区分同名。命中重复编号、编号与姓名冲突或命中多人时留给人工确认。统一全半角、大小写及不可见字符，常见形近字和近似姓名只作提示。短姓名、共用目录和重复编号需要核实。
- ZIP 默认先剔除格式、大小或命名异常的文件，再按重复策略选择。未分配、忽略及无法读取的文件不会打包。修改时间可能是下载时间。文件头检查只读前 16 字节，不能验证文件完整性或区分共用 ZIP 容器的 Office 格式。不会解压提交的压缩包。
- 生产版只加载同源静态资源，无上传接口、统计脚本或本地持久化。公开托管方可看到普通网页请求。需要隔离网络时，在本机启动静态服务。刷新或关闭标签页清空数据。剪贴板、下载的报告和压缩包可能包含个人信息。
- 建议使用近期桌面版 Chrome 或 Edge。剪贴板需要 HTTPS 或 localhost，也可手动复制。只导入可信名单，超大表格和压缩包可能耗尽浏览器内存。

## Development

Use Node.js 24 and npm. SheetJS CE is pinned to its distribution tarball in the lockfile. Installation needs access to npm and cdn.sheetjs.com.

### Project structure

```text
src/
  App.tsx                  Top-level shell wiring session controller, layout and modal host
  main.tsx                 Entrypoint importing modular CSS in cascade order
  hooks/
    useCheckerSession.ts   Session state, 20-step undo history, actions and export handlers
  components/
    Modal.tsx              Accessible dialog wrapper (Escape & busy guards)
    DropZone.tsx           Drag-and-drop import target for rosters and files/folders
    OverviewCard.tsx       Hero workflow banner, overview metrics, group bars and review jump
    ImportCards.tsx        Step 01 Roster and Step 02 Submissions cards
    ResultsSection.tsx     Filter tabs, group/search controls and results table
    WorkspacePanels.tsx    Modal panel contents (paste, map, rules, assign, copy, pack, reset)
    ColumnMapper.tsx       Header/encoding/duplicate diagnostics, ID/Name swap and preview
    RulesForm.tsx          Extension presets, size/naming/duplicate/signature/SHA-256 rules
    AssignmentForm.tsx     Candidate quick-pick chips, member dropdown, auto-match and ignore
  lib/
    model.ts               Shared types, defaults and path/Unicode normalization helpers
    rosterParser.ts        XLSX/XLS/CSV/TXT parsing (UTF-16 BOM / UTF-8 / GB18030) and column diagnostics
    fileChecks.ts          macOS/Office junk filter, header checks, ingestion and SHA-256 hashing
    matcher.ts             ID/name matching, similarity hints and duplicate selection
    renamer.ts             Filename sanitization and collision-safe ZIP path planning
    reports.ts             Labels, group stats, CSV/Markdown/reminder builders and sheet rows
    exports.ts             XLSX, ZIP and DOM-mounted blob download helpers
    outputs.ts             Re-export barrel for reports and exports
    demo.ts                32-student sample class generator
  styles/
    tokens.css             Reset, variables and base button/layout utilities
    layout.css             Header, hero, import cards, dropzones and footer
    overview.css           Summary metrics, progress bars, group filters and review prompt
    results.css            Toolbar, filter tabs, search input, table and tags
    dialogs.css            Modal, form controls, diagnostic banners, chips, busy overlay and toast
    responsive.css         Tablet/mobile (390px) layout fixes and print styles
```

```sh
npm ci
npm run dev
```

```sh
npx tsc --noEmit
npm test
npm run build
npm run preview
```

Serve `dist/` over HTTP(S). Relative assets support subdirectories. Opening `index.html` via `file://` is unsupported. The development server uses a live-reload connection. Use the production build to check privacy behavior.

For GitHub Pages, select **Settings → Pages → Source → GitHub Actions**. The [workflow](.github/workflows/deploy-pages.yml) tests pull requests and deploys successful builds on `main`.

本地开发和验证命令见上。用 HTTP(S) 静态服务托管 `dist/`，支持子目录。开发模式使用热更新连接，隐私检查请使用生产构建。在仓库设置中将 Pages 来源选为 GitHub Actions，推送至 `main` 后通过测试才会部署。

Contributions are welcome. Use fictional data in issues, screenshots and regression tests. 欢迎贡献，请使用虚构名单复现问题。
