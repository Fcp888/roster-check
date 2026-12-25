import { it, expect } from "vitest";
import { demo } from "../src/lib/demo";
import { hashCandidates } from "../src/lib/fileChecks";
import { members } from "../src/lib/rosterParser";
import { defaults } from "../src/lib/model";
import { audit } from "../src/lib/matcher";
import { initialOptions, plan, reportName } from "../src/lib/renamer";
import {
  excel,
  sheets,
  zip,
  csv,
  reminder,
  review,
  groupStats,
  missingCsvRows,
  plainMissingNames,
  markdownSummary,
} from "../src/lib/outputs";
import { file, student, students } from "./fixtures";
import * as x from "xlsx";
import JSZip from "jszip";
const en = (_: string, s: string) => s;
const zh = (s: string) => s;

const grouped = () =>
  audit(
    [
      student("001", "A", "Z"),
      student("002", "B", ""),
      student("003", "C", "Z"),
      student("004", "D", "A"),
      student("005", "", "Z"),
    ],
    [
      file("001.pdf", "1"),
      file("001.pdf", "2"),
      file("001.pdf", "3"),
      file("004.txt", "4"),
      file("999.pdf", "5"),
    ],
    defaults,
  );

it("counts members in first-seen group order, including flagged submissions and triple uploads", () => {
  const data = grouped();
  expect(groupStats(data, en)).toEqual([
    {
      group: "Z",
      total: 3,
      received: 1,
      missing: 2,
      duplicates: 1,
      rate: 1 / 3,
    },
    {
      group: "Other",
      total: 1,
      received: 0,
      missing: 1,
      duplicates: 0,
      rate: 0,
    },
    { group: "A", total: 1, received: 1, missing: 0, duplicates: 0, rate: 1 },
  ]);
  expect(groupStats(data, zh)[1].group).toBe("未分组");
  expect(data.people[1].member.group).toBe("");
  expect(groupStats(audit([], [], defaults), en)).toEqual([]);
});
it("keeps an actual group named Other separate from blank groups", () => {
  const data = audit(
    [student("1", "Alex", ""), student("2", "Jo", "Other")],
    [],
    defaults,
  );
  expect(groupStats(data, en).map((g) => g.group)).toEqual([
    "Other (2)",
    "Other",
  ]);
  expect(markdownSummary(data, en)).toContain(
    "- **Other (2)** (1)  Alex · 1\n- **Other** (1)  Jo · 2",
  );
});
it("exports only missing members in roster order, retaining raw blanks and leading zeros", () => {
  expect(missingCsvRows(grouped(), zh)).toEqual([
    ["编号", "姓名", "分组"],
    ["002", "B", ""],
    ["003", "C", "Z"],
    ["005", "", "Z"],
  ]);
  expect(
    missingCsvRows(
      audit(students, [file("001.pdf"), file("002.pdf", "2")], defaults),
      en,
    ),
  ).toEqual([["ID", "Name", "Group"]]);
});
it("uses the BOM, CRLF, quoting and formula guard for every missing CSV field", () => {
  const data = audit(
    [student("=1+1", ' @test,"B"', "＋SUM(1)"), student("-1", "+x", "\tcmd")],
    [],
    defaults,
  );
  expect(csv(missingCsvRows(data, en))).toBe(
    `\uFEFF"ID","Name","Group"\r\n"'=1+1","' @test,""B""","'＋SUM(1)"\r\n"'-1","'+x","'\tcmd"`,
  );
});
it("summarizes totals and rates, then lists only missing identities under each group", () => {
  expect(markdownSummary(grouped(), en)).toBe(`# Submission summary

Members 5 · Received 2 · Missing 3 · Duplicates 1 · Rate 40%

## By group

| Group | Members | Received | Missing | Duplicates | Rate |
| --- | ---: | ---: | ---: | ---: | ---: |
| Z | 3 | 1 | 2 | 1 | 33.3% |
| Other | 1 | 0 | 1 | 0 | 0% |
| A | 1 | 1 | 0 | 0 | 100% |

## Missing members

- **Z** (2)  C · 003, 005
- **Other** (1)  B · 002`);
  const report = markdownSummary(grouped(), zh);
  expect(report).toContain("## 分组统计");
  expect(report).toContain("- **未分组** (1)  B · 002");
  expect(report).toContain("C · 003、005");
});
it("protects Markdown structure and handles an empty or complete roster", () => {
  const data = audit([student("001", "A*\n[B]", "X|Y\r\nZ")], [], defaults);
  const report = markdownSummary(data, en);
  expect(report).toContain("| X\\|Y Z |");
  expect(report).toContain("A\\* \\[B\\]");
  expect(markdownSummary(audit([], [], defaults), en)).toContain("Rate 0%");
  expect(
    markdownSummary(audit([students[0]], [file("001.pdf")], defaults), zh),
  ).toContain("## 未交名单\n\n无");
});
it("writes localized group rows with numeric percentage cells", async () => {
  const data = sheets(grouped(), [], zh);
  expect(data.分组统计[0]).toEqual([
    "分组",
    "人数",
    "已提交",
    "未交",
    "重复提交",
    "提交率",
  ]);
  expect(data.分组统计[1]).toEqual(["Z", 3, 1, 2, 1, 1 / 3]);
  const book = x.read(await (await excel(data)).arrayBuffer());
  expect(book.Sheets.分组统计.F2).toMatchObject({
    t: "n",
    v: 1 / 3,
    w: "33.3%",
  });
});
it("groups reminders and substitutes tokens", () => {
  expect(reminder(students, "{count} {deadline}\n{list}", "Fri", en)).toEqual(
    "2 Fri\n一班 (2)  @张三 @李四",
  );
  expect(plainMissingNames(students, zh)).toBe("张三、李四");
  expect(plainMissingNames(students, en)).toBe("张三, 李四");
});
it("escapes quotes, delimiters and spreadsheet formulas", () => {
  expect(csv([["=abc", "+123", "@test", ' a,"b"']])).toEqual(
    `\uFEFF"'=abc","'+123","'@test"," a,""b"""`,
  );
});
it("preserves both identical submissions in the default renamed ZIP", async () => {
  const files = await hashCandidates(
    [file("001.pdf", "a"), file("李四.pdf", "b")],
    true,
  );
  const result = audit(students, files, defaults);
  expect(result.files.every((r) => r.issues.includes("sameContent"))).toBe(
    true,
  );
  const selected = plan(result, initialOptions, defaults.strategy);
  const archive = await JSZip.loadAsync(
    await (await zip(selected)).arrayBuffer(),
  );
  expect(Object.keys(archive.files)).toEqual(["001_张三.pdf", "002_李四.pdf"]);
  for (const entry of Object.values(archive.files))
    expect(await entry.async("string")).toBe("%PDF-1.7");
});
it("round-trips the demo through both export formats", async () => {
  const batch = await demo();
  expect(batch.skipped).toBe(2);
  const a = audit(members(batch.table), batch.files, defaults);
  expect(a.people).toHaveLength(32);
  expect(a.people.filter((p) => p.submissions.length === 0)).toHaveLength(8);
  expect(a.people.filter((p) => p.submissions.length > 1)).toHaveLength(2);
  expect(a.files.filter(review)).toHaveLength(2);
  expect(a.files.filter((f) => f.reason === "outside")).toHaveLength(3);
  const p = plan(a, initialOptions, defaults.strategy);
  expect(p).toHaveLength(21);
  const data = sheets(a, p, en);
  const book = x.read(await (await excel(data)).arrayBuffer());
  expect(book.SheetNames).toEqual([
    "Summary",
    "Members",
    "File issues",
    "By group",
  ]);
  const rows = (sheet: string) =>
    x.utils.sheet_to_json<Record<string, string | number>>(book.Sheets[sheet]);
  expect(rows("Summary")).toContainEqual({
    Metric: "Same content groups",
    Count: 1,
  });
  const people = rows("Members");
  expect(rows("By group")).toEqual([
    {
      Group: "计科 1 班",
      Members: 16,
      Received: 16,
      Missing: 0,
      Duplicates: 2,
      Rate: 1,
    },
    {
      Group: "计科 2 班",
      Members: 16,
      Received: 8,
      Missing: 8,
      Duplicates: 0,
      Rate: 0.5,
    },
  ]);
  expect(people).toHaveLength(32);
  expect(people.filter((r) => r["Same content IDs"]).map((r) => r.ID)).toEqual([
    "2024002",
    "2024003",
  ]);
  const issues = rows("File issues");
  expect(issues).toHaveLength(31);
  expect(issues.filter((r) => r["Same content ID"])).toEqual([
    expect.objectContaining({
      Path: "李欣怡.pdf",
      "ZIP path": "2024002_李欣怡.pdf",
      Issues: "Same content",
      "Same content ID": "C001",
    }),
    expect.objectContaining({
      Path: "2024003/最终版(2).pdf",
      "ZIP path": "2024003_王浩然.pdf",
      Issues: "Same content",
      "Same content ID": "C001",
    }),
  ]);
  const off = audit(members(batch.table), batch.files, {
    ...defaults,
    sameContent: false,
  });
  const disabled = sheets(off, [], en);
  expect(disabled.Summary).toContainEqual(["Same content groups", 0]);
  expect(disabled["File issues"].slice(1).every((r) => r.at(-1) === "")).toBe(
    true,
  );
  const archive = await JSZip.loadAsync(
    await (await zip(p, data)).arrayBuffer(),
  );
  expect(Object.keys(archive.files)).toHaveLength(22);
  expect(await archive.file(reportName)!.async("string")).toContain("苏念");
  for (const item of p)
    expect(await archive.file(item.path)!.async("string")).toEqual(
      await item.record.file.blob.text(),
    );
});
it("writes Members CSV by sheet name regardless of key order and rejects missing sheet", async () => {
  const data = grouped();
  const enSheets = sheets(data, [], en);
  const reordered = {
    "By group": enSheets["By group"],
    Summary: enSheets.Summary,
    Members: enSheets.Members,
    "File issues": enSheets["File issues"],
  };
  const enZip = await JSZip.loadAsync(
    await (await zip([], reordered)).arrayBuffer(),
  );
  expect(await enZip.file(reportName)!.async("string")).toBe(
    csv(enSheets.Members),
  );
  const zhSheets = sheets(data, [], zh);
  const zhReordered = {
    分组统计: zhSheets.分组统计,
    汇总: zhSheets.汇总,
    成员明细: zhSheets.成员明细,
  };
  const zhZip = await JSZip.loadAsync(
    await (await zip([], zhReordered)).arrayBuffer(),
  );
  expect(await zhZip.file(reportName)!.async("string")).toBe(
    csv(zhSheets.成员明细),
  );
  const explicitZip = await JSZip.loadAsync(
    await (await zip([], undefined, [["ID", "Name"]])).arrayBuffer(),
  );
  expect(await explicitZip.file(reportName)!.async("string")).toBe(
    csv([["ID", "Name"]]),
  );
  await expect(zip([], { Only: [["a"]] })).rejects.toThrow("Missing Members sheet");
});
