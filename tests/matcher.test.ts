import { expect, it } from "vitest";
import { audit, choose, match } from "../src/lib/matcher";
import { defaults } from "../src/lib/model";
import { student, students, file } from "./fixtures";
it.each([
  "001.pdf",
  "folder/001/报告.pdf",
  "００１张三.docx",
  "2026_001_x.zip",
])("finds the exact ID in %s", (path) => {
  expect(match(students, path)).toMatchObject({
    reason: "id",
    member: students[0],
  });
});
it.each(["报告张 三.pdf", "张\u200b三.docx", "张-三.doc", "张三/报告.pdf"])(
  "normalizes %s",
  (path) => {
    expect(match(students, path)).toMatchObject({
      reason: "name",
      member: students[0],
    });
  },
);
it("normalizes full width Latin and punctuation", () => {
  expect(match([student("AB89", "Ann Lee")], "ＡＮＮ-lee.pdf").reason).toBe(
    "name",
  );
  expect(match([student("AB89", "Ann Lee")], "ａｂ８９.pdf").reason).toBe("id");
});
it.each([
  "10012.pdf",
  "0019.pdf",
  "a001.pdf",
  "001/sub/最终版.pdf",
  "新建文档.docx",
])("rejects substrings, ancestors and strangers %s", (path) => {
  expect(match(students, path).reason).toBe("outside");
});
it("never assigns a shared name without evidence", () => {
  const list = [...students, student("003", "张三")];
  expect(match(list, "张三.pdf")).toMatchObject({
    reason: "conflict",
    candidates: [students[0], list[2]],
  });
  expect(match(list, "003张三.pdf").member).toBe(list[2]);
});
it("keeps duplicate IDs distinct even with a name present", () => {
  const list = [...students, student("001", "王五", "二班", "3")];
  expect(match(list, "001张三.pdf").member).toBeUndefined();
  expect(match(list, "001.pdf").candidates).toHaveLength(2);
});
it.each(["001/李四.pdf", "002_张三.pdf", "001_002.pdf", "张三李四.pdf"])(
  "does not silently resolve contradictory signals %s",
  (path) => {
    expect(match(students, path).reason).toBe("conflict");
    expect(match(students, path).member).toBeUndefined();
  },
);
it.each([
  "张参.pdf",
  "张晓.pdf",
  "陈雨.pdf",
  "陈小雨.pdf",
  "小明.pdf",
  "Аlice.pdf",
])("suggests but never assigns %s", (path) => {
  const suggestion = match(
    [...students, student("03", "陈小明"), student("04", "Alice")],
    path,
  );
  expect(suggestion.reason).toBe("similar");
  expect(suggestion.member).toBeUndefined();
});
it("suggests mixed-script lookalike IDs without assigning them", () => {
  const result = match([student("AB012", "陈明")], "АB012.pdf");
  expect(result.reason).toBe("similar");
  expect(result.member).toBeUndefined();
});
it("accounts for 500 independent submissions including nested files", () => {
  const people = Array.from({ length: 500 }, (_, n) =>
    student(String(2024000 + n), "学生" + (n + 1)),
  );
  const items = people.map((m) => file("班级/" + m.id + "/报告.pdf", m.id));
  const a = audit(people, items, defaults);
  expect(
    a.people.every(
      (p) =>
        p.submissions.length === 1 && p.submissions[0].file.key === p.member.id,
    ),
  ).toBe(true);
});
it("supports reassignment, ignored submissions and validation independent of match", () => {
  const a = audit(
    students,
    [file("001.pdf"), file("random.pdf", "2")],
    { ...defaults, naming: "both" },
    { 1: "002", 2: "ignore" },
  );
  expect(a.people.map((p) => p.submissions.length)).toEqual([0, 1]);
  expect(a.files[0]).toMatchObject({ reason: "manual", issues: ["naming"] });
  expect(a.files[1].reason).toBe("ignored");
});
it("requires naming evidence on the filename itself", () => {
  expect(
    audit(students, [file("001/张三.pdf")], { ...defaults, naming: "id" })
      .files[0].issues,
  ).toEqual(["naming"]);
  expect(
    audit(students, [file("001_张三.pdf")], { ...defaults, naming: "both" })
      .files[0].issues,
  ).toEqual([]);
});
it("sorts duplicates without mutating the audit", () => {
  const a = audit(
    students,
    [file("001_a.pdf", "a", 5, "%PDF-xxxx"), file("001_b.pdf", "b", 10)],
    defaults,
  );
  expect(choose(a.files, "keep-latest")).toEqual([a.files[1]]);
  expect(choose(a.files, "keep-largest")).toEqual([a.files[0]]);
  expect(choose(a.files, "keep-all-numbered")).toEqual([...a.files].reverse());
});
it("breaks identical timestamps and sizes by path", () => {
  const a = audit(
    students,
    [file("001_b.pdf"), file("001_a.pdf", "2")],
    defaults,
  );
  expect(choose(a.files, "keep-latest")[0]).toBe(a.files[1]);
});
