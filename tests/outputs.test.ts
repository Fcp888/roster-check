import { it, expect } from "vitest";
import { demo } from "../src/lib/demo";
import { members } from "../src/lib/rosterParser";
import { defaults } from "../src/lib/model";
import { audit } from "../src/lib/matcher";
import { initialOptions, plan, reportName } from "../src/lib/renamer";
import { excel, sheets, zip, csv, reminder, review } from "../src/lib/outputs";
import { students } from "./fixtures";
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
  expect(x.utils.sheet_to_json(book.Sheets.Members)).toHaveLength(32);
  expect(x.utils.sheet_to_json(book.Sheets["File issues"])).toHaveLength(31);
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
