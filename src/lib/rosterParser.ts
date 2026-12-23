import { compact, normalize, type Member } from "./model";
export type Columns = { name: number; id: number; group: number };
export type Table = {
  rows: string[][];
  columns: Columns;
  header: number;
  width: number;
};
const aliases = {
  name: [
    "姓名",
    "名字",
    "学生姓名",
    "员工姓名",
    "name",
    "studentname",
    "fullname",
  ],
  id: ["学号", "工号", "编号", "id", "studentid", "employeeid", "学工号"],
  group: ["班级", "分组", "组别", "部门", "group", "class", "department"],
};
const idLike = (v: string) => /^(?=.*\d)[a-z\d_-]+$/i.test(normalize(v));
export function detect(input: string[][]): Table {
  const rows = input
    .map((r) => Array.from(r, (c) => String(c ?? "").trim()))
    .filter((r) => r.some(Boolean));
  if (!rows.length) throw Error("roster");
  let header = -1,
    columns: Columns = { name: -1, id: -1, group: -1 },
    best = 0;
  rows.slice(0, 20).forEach((r, index) => {
    const find = (k: keyof Columns) =>
      r.findIndex((c) => aliases[k].includes(compact(c)));
    const map = { name: find("name"), id: find("id"), group: find("group") };
    const score =
      Number(map.name >= 0) * 2 + Number(map.id >= 0) + Number(map.group >= 0);
    if (score > best && (map.name >= 0 || map.id >= 0)) {
      best = score;
      header = index;
      columns = map;
    }
  });
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0);
  if (header === -1) {
    const sample = rows.slice(0, 30);
    const indices = Array.from({ length: width }, (_, i) => i);
    const id =
      indices.find(
        (i) =>
          sample.filter((r) => idLike(r[i] || "")).length > sample.length / 2,
      ) ?? -1;
    const rest = indices.filter((i) => i !== id);
    columns = { id, name: rest[0] ?? -1, group: rest[1] ?? -1 };
  }
  return { rows, header, columns, width };
}
// Delimited input preserves empty fields, escaped quotes and line breaks in CSV.
export function parseText(text: string) {
  const raw = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trimEnd();
  const delim = raw.includes("\t")
    ? "\t"
    : raw.includes(",")
      ? ","
      : raw.includes("，")
        ? "，"
        : "";
  if (!delim) return detect(raw.split("\n").map((l) => l.trim().split(/\s+/)));
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"' && quoted && raw[i + 1] === '"') {
      field += '"';
      i++;
    } else if (c === '"' && (quoted || !field)) {
      quoted = !quoted;
    } else if (!quoted && (c === delim || c === "\n")) {
      row.push(field);
      field = "";
      if (c === "\n") {
        rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error("roster");
  rows.push([...row, field]);
  return detect(rows);
}
export type ColumnKey = keyof Columns;
export type TableDiagnostics = {
  hasHeader: boolean;
  duplicateColumns: [ColumnKey, ColumnKey][];
  hasEncodingIssue: boolean;
};
export function inspectTable(table: Table): TableDiagnostics {
  const keys: ColumnKey[] = ["id", "name", "group"];
  const duplicateColumns: [ColumnKey, ColumnKey][] = [];
  for (let i = 0; i < keys.length; i++) {
    const col = table.columns[keys[i]];
    if (col < 0) continue;
    for (let j = i + 1; j < keys.length; j++) {
      if (table.columns[keys[j]] === col) {
        duplicateColumns.push([keys[i], keys[j]]);
      }
    }
  }
  const hasEncodingIssue = table.rows.some((row) =>
    row.some((cell) => cell.includes("\uFFFD")),
  );
  return {
    hasHeader: table.header >= 0,
    duplicateColumns,
    hasEncodingIssue,
  };
}
export function members(table: Table): Member[] {
  const { columns: c, header, rows } = table;
  const mapped = Object.values(c).filter((n) => n >= 0);
  if (new Set(mapped).size !== mapped.length) return [];
  return rows
    .slice(header + 1)
    .map((r, i) => ({
      key: String(header + i + 2),
      id: r[c.id] || "",
      name: r[c.name] || "",
      group: r[c.group] || "",
    }))
    .filter((m) => m.name || m.id);
}
export async function readRoster(file: File) {
  if (!/\.(xlsx?|csv|txt)$/i.test(file.name)) throw Error("roster");
  if (/\.(csv|txt)$/i.test(file.name)) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let text: string;
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      text = new TextDecoder("utf-16le").decode(buf);
    } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      text = new TextDecoder("utf-16be").decode(buf);
    } else {
      text = new TextDecoder().decode(buf);
      if (text.includes("\uFFFD"))
        text = new TextDecoder("gb18030").decode(buf);
    }
    return parseText(text);
  }
  const x = await import("xlsx");
  const book = x.read(await file.arrayBuffer(), {
    sheets: 0,
    cellHTML: false,
    cellFormula: false,
  });
  const sheet = book.Sheets[book.SheetNames[0]];
  return detect(
    x.utils.sheet_to_json<string[]>(sheet, {
      header: 1,
      raw: false,
      defval: "",
    }),
  );
}
