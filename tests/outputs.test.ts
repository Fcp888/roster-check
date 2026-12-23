import { it, expect } from "vitest";
import { demo } from "../src/lib/demo";
import { hashCandidates } from "../src/lib/fileChecks";
import { members } from "../src/lib/rosterParser";
import { defaults } from "../src/lib/model";
import { audit } from "../src/lib/matcher";
import { initialOptions, plan, reportName } from "../src/lib/renamer";
import { excel, sheets, zip, csv, reminder, review } from "../src/lib/outputs";
import { file, students } from "./fixtures";
import * as x from "xlsx";
import JSZip from "jszip";
const en = (_: string, s: string) => s;
it("groups reminders and substitutes tokens", () => {
  expect(reminder(students, "{count} {deadline}\n{list}", "Fri", en)).toEqual(
    "2 Fri\n一班 (2)  @张三 @李四",
  );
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
  expect(book.SheetNames).toEqual(["Summary", "Members", "File issues"]);
  const rows = (sheet: string) =>
    x.utils.sheet_to_json<Record<string, string | number>>(book.Sheets[sheet]);
  expect(rows("Summary")).toContainEqual({
    Metric: "Same content groups",
    Count: 1,
  });
  const people = rows("Members");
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
