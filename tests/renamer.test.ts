import { it, expect } from "vitest";
import { safe, plan, initialOptions, reportName } from "../src/lib/renamer";
import { audit } from "../src/lib/matcher";
import { defaults } from "../src/lib/model";
import { student, students, file } from "./fixtures";
it.each([
  ['<>:"/\\|?*测试. ', "测试"],
  ["..", "_"],
  ["CON.txt", "_CON.txt"],
  ["LPT¹", "_LPT1"],
  ["nul", "_nul"],
  ["a\u0000b", "ab"],
  ["a\u202eb", "ab"],
  ["／／．．", "_"],
])("sanitizes %s", (s, result) => expect(safe(s)).toBe(result));
it("bounds long names", () => expect(safe("张".repeat(500))).toHaveLength(140));
const batch = audit(
  students,
  [file("001_a.pdf", "a"), file("001_b.pdf", "b"), file("002_C.PDF", "c")],
  defaults,
);
it("supports all tokens and subfolders", () => {
  const paths = plan(
    batch,
    {
      ...initialOptions,
      group: true,
      template: "{group}_{name}_{id}_{orig}_{seq}.{ext}",
    },
    "keep-all-numbered",
  ).map((p) => p.path);
  expect(paths).toEqual([
    "一班/一班_张三_001_001_a_1.pdf",
    "一班/一班_张三_001_001_b_2.pdf",
    "一班/一班_李四_002_002_C_1.pdf",
  ]);
});
it("numbers collisions and preserves real extensions", () => {
  expect(
    plan(
      batch,
      { ...initialOptions, template: "../a" },
      "keep-all-numbered",
    ).map((p) => p.path),
  ).toEqual(["..a.pdf", "..a_2.pdf", "..a_3.pdf"]);
});
it("numbers retained duplicates even when their original stems differ", () => {
  expect(
    plan(
      batch,
      { ...initialOptions, template: "{orig}" },
      "keep-all-numbered",
    )[1].path,
  ).toEqual("001_b_2.pdf");
});
it("reserves CSV report and compares names case insensitively", () => {
  const roster = [
    student("01", "Foo"),
    student("02", "foo"),
    student("03", "核对报告"),
  ];
  const a = audit(
    roster,
    roster.map((m) => file(m.id + ".csv", m.id)),
    { ...defaults, allowed: [] },
  );
  expect(
    plan(a, { ...initialOptions, template: "{name}" }, "keep-largest").map(
      (p) => p.path,
    ),
  ).toEqual(["Foo.csv", "foo_2.csv", reportName.replace(".csv", "_2.csv")]);
});
it("separates groups after sanitizing colliding names", () => {
  const a = audit(
    [student("001", "A", "A?"), student("002", "B", "A*")],
    batch.files.map((r) => r.file),
    defaults,
  );
  expect(
    plan(a, { ...initialOptions, group: true }, "keep-latest").map(
      (p) => p.path.split("/")[0],
    ),
  ).toEqual(["A", "A_2"]);
});
it("filters before choosing duplicates and never exports unassigned files", () => {
  const a = audit(
    students,
    [
      file("001.pdf", "ok"),
      file("001.pdf", "bad", 2, "txt"),
      file("stranger.pdf", "none"),
    ],
    defaults,
  );
  expect(
    plan(a, initialOptions, "keep-latest").map((p) => p.record.file.key),
  ).toEqual(["ok"]);
  expect(
    plan(a, { ...initialOptions, includeIssues: true }, "keep-latest").map(
      (p) => p.record.file.key,
    ),
  ).toEqual(["bad"]);
});
it("strips separator before {ext} for both dot and underscore templates without trimming names", () => {
  const a = audit(
    [student("2024001", "张三"), student("2024002", "李四_")],
    [file("2024001.pdf", "1"), file("2024002.pdf", "2")],
    defaults,
  );
  expect(
    plan(a, { ...initialOptions, template: "{id}_{name}_{ext}" }, "keep-latest").map(
      (p) => p.path,
    ),
  ).toEqual(["2024001_张三.pdf", "2024002_李四_.pdf"]);
  expect(
    plan(a, { ...initialOptions, template: "{id}_{name}{ext}" }, "keep-latest").map(
      (p) => p.path,
    ),
  ).toEqual(["2024001_张三.pdf", "2024002_李四_.pdf"]);
});
