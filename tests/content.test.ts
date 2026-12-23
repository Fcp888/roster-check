import { afterEach, expect, it, vi } from "vitest";
import { hashCandidates } from "../src/lib/fileChecks";
import { audit } from "../src/lib/matcher";
import { defaults } from "../src/lib/model";
import { initialOptions, plan } from "../src/lib/renamer";
import { file, students } from "./fixtures";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const pair = () => [file("001.pdf", "a"), file("李四.pdf", "b")];

it("marks both owners of identical bytes without changing submission counts", async () => {
  const files = await hashCandidates(pair(), true);
  const result = audit(students, files, defaults);
  expect(result.files.map((r) => r.contentGroup)).toEqual(["C001", "C001"]);
  for (const { member, submissions } of result.people) {
    expect(submissions).toHaveLength(1);
    expect(submissions[0].member).toBe(member);
    expect(submissions[0].issues).toEqual(["sameContent"]);
  }
});

it("never hashes empty files, unique sizes or unreadable headers", async () => {
  const inputs = [
    file("a.pdf", "a", 1, ""),
    file("b.pdf", "b", 1, ""),
    file("c.pdf", "c"),
    { ...file("d.pdf", "d"), header: null },
    file("e.pdf", "e", 1, "%PDF-1.7 unique"),
  ];
  const reads = inputs.map((f) => vi.spyOn(f.blob, "arrayBuffer"));
  const files = await hashCandidates(inputs, true);
  for (const read of reads) expect(read).not.toHaveBeenCalled();
  const result = audit([], files, defaults);
  expect(result.files.map((r) => r.issues)).toEqual([
    ["empty"],
    ["empty"],
    [],
    ["unreadable"],
    [],
  ]);
  expect(result.files.every((r) => !r.contentGroup)).toBe(true);
});

it("compares full SHA-256 digests even when sizes and headers match", async () => {
  const digest = vi.spyOn(crypto.subtle, "digest");
  const inputs = ["A", "B", "C", "B", "A", "B"].map((suffix, i) =>
    file(i + ".pdf", String(i), 1, "%PDF-1.7 identical header " + suffix),
  );
  const files = await hashCandidates(inputs, true);
  expect(digest).toHaveBeenCalledTimes(inputs.length);
  for (const [algorithm, bytes] of digest.mock.calls) {
    expect(algorithm).toBe("SHA-256");
    expect(bytes.byteLength).toBe(inputs[0].size);
  }
  const result = audit([], files, defaults);
  expect(result.files.map((r) => r.contentGroup)).toEqual([
    "C001",
    "C002",
    undefined,
    "C002",
    "C001",
    "C002",
  ]);
  expect(result.files[2].issues).toEqual([]);
});

it("checks new size matches across imports without mutating history or re-reading cached files", async () => {
  const [first, second] = pair();
  const read = vi.spyOn(first.blob, "arrayBuffer");
  const original = await hashCandidates([first], true);
  expect(read).not.toHaveBeenCalled();
  const both = await hashCandidates([...original, second], true);
  expect(original[0].sha256).toBeUndefined();
  const more = await hashCandidates([...both, file("third.pdf", "c")], true);
  expect(read).toHaveBeenCalledTimes(1);
  expect(
    audit(students, more, defaults).files.map((r) => r.contentGroup),
  ).toEqual(["C001", "C001", "C001"]);
});

it("skips reads when disabled and clears existing flags and IDs on toggle or ignore", async () => {
  const inputs = pair();
  const digest = vi.spyOn(crypto.subtle, "digest");
  const disabled = { ...defaults, sameContent: false };
  await hashCandidates(inputs, disabled.sameContent);
  expect(digest).not.toHaveBeenCalled();
  const files = await hashCandidates(inputs, true);
  expect(audit(students, files, defaults).files[0].contentGroup).toBe("C001");
  for (const result of [
    audit(students, files, disabled),
    audit(students, files, defaults, { b: "ignore" }),
  ]) {
    for (const r of result.files) {
      expect(r.issues).toEqual([]);
      expect(r.contentGroup).toBeUndefined();
    }
  }
});

it("shows unavailable Web Crypto as unchecked without blocking ZIP selection", async () => {
  vi.stubGlobal("crypto", undefined);
  const inputs = pair();
  const read = vi.spyOn(inputs[0].blob, "arrayBuffer");
  const files = await hashCandidates(inputs, true);
  expect(read).not.toHaveBeenCalled();
  const result = audit(students, files, defaults);
  for (const r of result.files) {
    expect(r.issues).toEqual(["contentUnchecked"]);
    expect(r.contentGroup).toBeUndefined();
  }
  expect(plan(result, initialOptions, defaults.strategy)).toHaveLength(2);
});

it("isolates a failed read and still groups the other files", async () => {
  const failed = file("broken.pdf", "x");
  vi.spyOn(failed.blob, "arrayBuffer").mockRejectedValue(new Error("read"));
  const files = await hashCandidates([failed, ...pair()], true);
  const result = audit(students, files, defaults);
  expect(result.files.map((r) => r.issues)).toEqual([
    ["contentUnchecked"],
    ["sameContent"],
    ["sameContent"],
  ]);
});

it("still applies other validation issues before choosing a duplicate for ZIP", async () => {
  const files = await hashCandidates(
    [...pair(), file("001.txt", "c", 2)],
    true,
  );
  const result = audit(students, files, defaults);
  expect(result.files[2].issues).toEqual(["extension", "sameContent"]);
  expect(
    plan(result, initialOptions, defaults.strategy).map(
      (p) => p.record.file.key,
    ),
  ).toEqual(["a", "b"]);
});
