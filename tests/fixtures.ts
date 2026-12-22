import type { LocalFile, Member } from "../src/lib/model";
export const student = (
  id: string,
  name: string,
  group = "一班",
  key = id,
): Member => ({ key, id, name, group });
export const students = [student("001", "张三"), student("002", "李四")];
export function file(
  path: string,
  key = "1",
  modified = 1,
  body = "%PDF-1.7",
): LocalFile {
  const blob = new Blob([body]);
  return {
    path,
    key,
    modified,
    blob,
    size: blob.size,
    header: new TextEncoder().encode(body),
  };
}
