import { detect } from "./rosterParser";
import { hashCandidates, ingest } from "./fileChecks";
import { defaults } from "./model";

function pdf(id: string) {
  const stream = `BT /F1 22 Tf 60 740 Td (Roster Check  /  Demo submission ${id}) Tj ET`;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>",
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`,
  ];
  let doc = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  objects.forEach((obj, i) => {
    xref += String(doc.length).padStart(10, "0") + " 00000 n \n";
    doc += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  return (
    doc +
    xref +
    "trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n" +
    doc.length +
    "\n%%EOF"
  );
}
export async function demo(sameContent = defaults.sameContent) {
  const names =
    "陈思远 李欣怡 王浩然 赵雨桐 刘子涵 张伟 林晓宇 许清扬 周可欣 徐嘉宁 黄一诺 吴昊 孙梦琪 胡睿 朱子墨 蒋晨 郑心悦 马嘉乐 高远 何沐阳 罗依依 郭俊杰 董明轩 萧雅婷 唐皓宇 谢婉清 宋安然 沈乐天 张伟 梁若曦 顾子航 苏念".split(
      " ",
    );
  const rows = names.map((name, i) => [
    String(2024001 + i),
    name,
    i < 16 ? "计科 1 班" : "计科 2 班",
  ]);
  const inputs: { file: File; path: string }[] = [];
  function add(path: string, content: string) {
    inputs.push({
      path,
      file: new File([content], path.split("/").at(-1)!, {
        lastModified: Date.UTC(2026, 8, 3, 9, inputs.length * 3),
      }),
    });
  }
  rows.slice(0, 24).forEach(([id, name], i) => {
    const paths = [
      id + ".pdf",
      name + ".pdf",
      id + "/最终版(2).pdf",
      name + ".txt",
      id + "_作业.pdf",
      id + "_" + name + ".docx",
    ];
    // Two different students with one submission each sent the same PDF.
    const pdfId = i === 2 ? rows[1][0] : id;
    add(
      paths[i] || id + "_" + name + "_课程报告.pdf",
      i === 4 ? "" : i === 3 ? "demo text" : pdf(pdfId),
    );
    if (i === 0 || i === 9) add(name + "_修订版.pdf", pdf(id + " revised"));
  });
  add("张伟.pdf", pdf("shared"));
  add("唐浩宇.pdf", pdf("typo"));
  add("新建文档.docx", "demo renamed text");
  add("最终版(2).pdf", pdf("unknown"));
  add("9999999_钱小北.pdf", pdf("visitor"));
  add("Thumbs.db", "");
  add("~$课程报告.docx", "");
  const batch = await ingest(inputs, 0);
  return {
    table: detect([["学号", "姓名", "班级"], ...rows]),
    files: await hashCandidates(batch.files, sameContent),
    skipped: batch.skipped,
  };
}
