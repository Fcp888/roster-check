import { reportName, type Planned } from "./renamer";
import { csv, type Sheets } from "./reports";

export async function excel(data: Sheets) {
  const x = await import("xlsx");
  const book = x.utils.book_new();
  for (const [name, rows] of Object.entries(data)) {
    const ws = x.utils.aoa_to_sheet(
      rows.map((row) =>
        row.map((v) => (typeof v === "string" ? v.slice(0, 32767) : v)),
      ),
    );
    if (name === "By group" || name === "分组统计") {
      for (let row = 2; row <= rows.length; row++) ws["F" + row].z = "0.0%";
    }
    ws["!cols"] = rows[0].map((_, i) => ({
      wch: Math.min(
        65,
        Math.max(
          15,
          ...rows.slice(0, 100).map((r) => String(r[i]).length * 1.5 + 2),
        ),
      ),
    }));
    ws["!autofilter"] = { ref: ws["!ref"]! };
    x.utils.book_append_sheet(book, ws, name);
  }
  return new Blob(
    [x.write(book, { type: "array", bookType: "xlsx", compression: true })],
    {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  );
}

export async function zip(
  plan: Planned[],
  report?: Sheets,
  memberRows?: (string | number)[][],
) {
  const JSZip = (await import("jszip")).default;
  const archive = new JSZip();
  for (const item of plan)
    archive.file(item.path, await item.record.file.blob.arrayBuffer(), {
      date: new Date(item.record.file.modified),
    });
  if (memberRows) {
    archive.file(reportName, csv(memberRows));
  } else if (report) {
    const rows = report["成员明细"] ?? report["Members"];
    if (!rows) throw new Error("Missing Members sheet");
    archive.file(reportName, csv(rows));
  }
  return archive.generateAsync({ type: "blob" });
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
