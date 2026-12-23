import { expect, it } from "vitest";
import {
  detect,
  inspectTable,
  members,
  parseText,
  readRoster,
} from "../src/lib/rosterParser";
import * as x from "xlsx";
it.each([
  "学号,姓名,班级",
  "工号,姓名,部门",
  "编号,姓名,分组",
  "ID,Name,Group",
  "Student ID,Full Name,Class",
])("recognizes header %s after a title", (h) => {
  const t = parseText("\uFEFFClass 1\r\n" + h + "\r\n0001,张三,1班\n");
  expect(t.header).toBe(1);
  expect(members(t)).toEqual([
    { key: "3", id: "0001", name: "张三", group: "1班" },
  ]);
});
it("preserves empty columns, commas, newlines and escaped quotes", () => {
  const rows = members(
    parseText('name,id,group\n"Smith, ""Jack""",,A\n"Ann\nLee",003,'),
  );
  expect(rows[0]).toMatchObject({ id: "", name: 'Smith, "Jack"', group: "A" });
  expect(rows[1]).toMatchObject({ id: "003", name: "Ann\nLee", group: "" });
});
it.each([
  "2024001 张三 计科1班",
  "张三\t2024001\t计科1班",
  "2024001，张三，计科1班",
])("detects headerless text %s", (line) => {
  expect(members(parseText(line))[0]).toMatchObject({
    id: "2024001",
    name: "张三",
    group: "计科1班",
  });
});
it("supports single column lists", () => {
  expect(members(parseText("张三\n李四"))[0].name).toBe("张三");
  expect(members(parseText("0001\n0002"))[0].id).toBe("0001");
});
it("keeps duplicate rows, allows remapping, and rejects double mapped fields", () => {
  const t = detect([
    ["班级", "姓名", "编号"],
    ["甲", "赵", "4"],
    ["甲", "赵", "4"],
  ]);
  expect(members(t)[0].key).not.toBe(members(t)[1].key);
  expect(members({ ...t, columns: { name: 0, id: 2, group: 1 } })[0].name).toBe(
    "甲",
  );
  expect(members({ ...t, columns: { name: 0, id: 0, group: -1 } })).toEqual([]);
});
it.each(["", "\n  ", 'id,name\n1,"abc'])("rejects malformed input", (s) =>
  expect(() => parseText(s)).toThrow(),
);
it.each(["xls", "xlsx"] as const)(
  "reads formatted numbers in %s",
  async (bookType) => {
    const wb = x.utils.book_new(),
      ws = x.utils.aoa_to_sheet([
        ["姓名", "学号"],
        ["王一", 7],
      ]);
    ws.B2.z = "0000";
    x.utils.book_append_sheet(wb, ws, "Roster");
    const t = await readRoster(
      new File([x.write(wb, { type: "array", bookType })], "class." + bookType),
    );
    expect(members(t)[0].id).toBe("0007");
  },
);
it("inspects header presence, duplicate column selections, and replacement characters", () => {
  const clean = detect([
    ["学号", "姓名", "班级"],
    ["001", "张三", "1班"],
  ]);
  expect(inspectTable(clean)).toEqual({
    hasHeader: true,
    duplicateColumns: [],
    hasEncodingIssue: false,
  });
  expect(
    inspectTable({ ...clean, columns: { id: 0, name: 0, group: 2 } }),
  ).toEqual({
    hasHeader: true,
    duplicateColumns: [["id", "name"]],
    hasEncodingIssue: false,
  });
  const garbled = detect([["001", "\uFFFD\uFFFD"]]);
  expect(inspectTable(garbled)).toEqual({
    hasHeader: false,
    duplicateColumns: [],
    hasEncodingIssue: true,
  });
});
it("decodes UTF-16LE and UTF-16BE BOM CSV/TXT files", async () => {
  const text = "ID,Name\n001,张三";
  const leBytes = new Uint8Array(2 + text.length * 2);
  leBytes[0] = 0xff;
  leBytes[1] = 0xfe;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    leBytes[2 + i * 2] = code & 0xff;
    leBytes[2 + i * 2 + 1] = code >> 8;
  }
  const beBytes = new Uint8Array(2 + text.length * 2);
  beBytes[0] = 0xfe;
  beBytes[1] = 0xff;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    beBytes[2 + i * 2] = code >> 8;
    beBytes[2 + i * 2 + 1] = code & 0xff;
  }
  const leTable = await readRoster(new File([leBytes], "roster-le.csv"));
  const beTable = await readRoster(new File([beBytes], "roster-be.txt"));
  expect(members(leTable)[0]).toMatchObject({ id: "001", name: "张三" });
  expect(members(beTable)[0]).toMatchObject({ id: "001", name: "张三" });
});
