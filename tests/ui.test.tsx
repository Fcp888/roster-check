import { it, expect, onTestFinished, vi } from "vitest";
import { JSDOM } from "jsdom";
import { setImmediate } from "node:timers/promises";

import App from "../src/App";
async function mount() {
  const dom = new JSDOM('<div id="root"></div>');
  const { window } = dom;
  vi.stubGlobal("window", window);
  vi.stubGlobal("document", window.document);
  window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const { createRoot } = await import("react-dom/client");
  const { flushSync } = await import("react-dom");
  const root = createRoot(document.getElementById("root")!);
  const el = (selector: string) =>
    document.querySelector<HTMLElement>(selector)!;
  const click = (label: string) =>
    flushSync(() => {
      const btn = Array.from(document.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === label,
      );
      if (!btn) throw Error("Button missing: " + label);
      btn.click();
    });
  const wait = async (selector: string) => {
    await expect.poll(() => !!el(selector)).toBe(true);
  };
  onTestFinished(async () => {
    root.unmount();
    // React's queued passive effects still access window after unmount.
    await setImmediate();
    window.close();
    vi.unstubAllGlobals();
  });
  flushSync(() => root.render(<App />));
  const toggleContent = () => {
    click("Rules");
    flushSync(() => el('dialog input[name="sameContent"]').click());
    click("Apply rules");
  };
  const enter = (selector: string, value: string) =>
    flushSync(() => {
      const input = el(selector);
      Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(input),
        "value",
      )!.set!.call(input, value);
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
  const pasteRoster = async (rows: string[]) => {
    click("Paste text");
    enter("dialog textarea", ["ID,Name,Group", ...rows].join("\n"));
    click("Preview");
    await wait("dialog fieldset:not([disabled]) select");
    click("Import · " + rows.length);
  };
  const groupFilter = () => el(".filters select") as HTMLSelectElement;
  const chooseGroup = (value: string) =>
    flushSync(() => {
      const select = groupFilter();
      select.value = value;
      select.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
  const search = (value: string) => enter("input[type=search]", value);
  return {
    el,
    click,
    wait,
    flushSync,
    window,
    toggleContent,
    search,
    pasteRoster,
    groupFilter,
    chooseGroup,
  };
}

it("syncs group bars and dropdown with scoped counts, candidate files, search and tabs", async () => {
  const { click, wait, el, flushSync, search, groupFilter, chooseGroup } =
    await mount();
  click("EN");
  click("Try demo data");
  await wait("table");
  const bars =
    document.querySelectorAll<HTMLButtonElement>(".group-bars button");
  expect(bars).toHaveLength(2);
  expect(bars[1].querySelector("small")?.textContent).toBe("8/16");
  expect(bars[1].querySelector("strong")?.textContent).toBe("50%");
  flushSync(() => bars[1].click());
  expect(groupFilter().value).toBe("计科 2 班");
  expect(el(".toolbar small").textContent).toContain("include all groups");
  expect(bars[1].getAttribute("aria-pressed")).toBe("true");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(18);
  click("Received8");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(8);
  click("Missing8");
  search("2024032");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(el("tbody").textContent).toContain("苏念");
  chooseGroup("计科 1 班");
  expect(bars[0].getAttribute("aria-pressed")).toBe("true");
  expect(el(".tabs [aria-pressed=true]").textContent).toBe("Missing0");
  expect(el(".empty")).toBeTruthy();
  search("");
  click("Duplicates2");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
  click("Review1");
  expect(el("tbody").textContent).toContain("张伟.pdf");
  expect(el("tbody").textContent).not.toContain("唐浩宇.pdf");
  click("Issues5");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(5);
  expect(el("tbody").textContent).not.toContain("新建文档.docx");
  chooseGroup("计科 2 班");
  expect(el(".tabs [aria-pressed=true]").textContent).toBe("Issues0");
  click("Unmatched0");
  flushSync(() => bars[1].click());
  expect(groupFilter().value).toBe("");
  expect(el(".toolbar small")).toBeNull();
  expect(el(".tabs [aria-pressed=true]").textContent).toBe("Unmatched3");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(3);
});

it("distinguishes a blank group across languages and clears a vanished group even after undo", async () => {
  const { click, el, pasteRoster, groupFilter, chooseGroup } = await mount();
  click("EN");
  await pasteRoster(["001,Amy,", "002,Bo,Other"]);
  chooseGroup("Other (2)");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(el("tbody").textContent).toContain("Amy");
  click("中文");
  expect(groupFilter().value).toBe("未分组");
  click("EN");
  await pasteRoster(["003,Cat,North", "004,Dan,South"]);
  expect(groupFilter().value).toBe("");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
  click("Undo");
  expect(groupFilter().value).toBe("");
  chooseGroup("Other");
  expect(el("tbody").textContent).toContain("Bo");
  chooseGroup("");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
  await pasteRoster(["005,Eve,North"]);
  expect(groupFilter()).toBeNull();
  expect(el(".group-bars")).toBeNull();
  expect(el("tbody").textContent).toContain("Eve");
});

it("downloads the full missing CSV and offers the exact Markdown for manual copy on denial", async () => {
  const { click, el, wait, flushSync, window, pasteRoster, chooseGroup } =
    await mount();
  const writeText = vi
    .fn()
    .mockRejectedValueOnce(new Error("denied"))
    .mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const url = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:missing");
  const download = vi
    .spyOn(window.HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  onTestFinished(() => {
    vi.restoreAllMocks();
  });
  click("EN");
  await pasteRoster(["001,=Amy,East", "002,Bo,West"]);
  chooseGroup("West");
  flushSync(() => el('[aria-label="Edit reminder"]').click());
  click("Missing CSV");
  expect(download.mock.instances[0]).toMatchObject({ download: "Missing.csv" });
  const blob = url.mock.calls[0][0] as Blob;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  expect(new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)).toBe(
    `\uFEFF"ID","Name","Group"\r\n"001","'=Amy","East"\r\n"002","Bo","West"`,
  );
  click("Copy Markdown");
  await wait('dialog [role="status"]');
  expect(el('dialog [role="status"]').textContent).toContain("copy manually");
  const preview = el("dialog label textarea[readonly]") as HTMLTextAreaElement;
  expect(preview.value).toBe(writeText.mock.calls[0][0]);
  expect(preview.value).toContain("## By group");
  expect(preview.value).toContain("=Amy · 001");
  expect(preview.value).toContain("Bo · 002");
  click("Copy Markdown");
  await wait(".toast");
  expect(el("dialog")).toBeNull();
  expect(el(".toast").textContent).toBe("Markdown copied");
  click("Reminder");
  await expect.poll(() => writeText.mock.calls.length).toBe(3);
  expect(writeText.mock.calls[2][0]).toContain("2 submissions missing");
});

it("keeps Markdown available from the reminder menu after everyone submits", async () => {
  const { click, el, wait, flushSync, window, pasteRoster } = await mount();
  click("EN");
  await pasteRoster(["001,Amy,East"]);
  const picker = document.querySelectorAll("input[type=file]")[1];
  Object.defineProperty(picker, "files", {
    value: [new File(["%PDF-1.6"], "001.pdf")],
  });
  flushSync(() =>
    picker.dispatchEvent(new window.Event("change", { bubbles: true })),
  );
  await wait("tbody .file");
  expect(el(".toolbar .split button:disabled").textContent).toBe("Reminder");
  flushSync(() => el('[aria-label="Edit reminder"]').click());
  expect(el(".report-actions button:disabled").textContent).toBe("Missing CSV");
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  click("Copy Markdown");
  await wait(".toast");
  expect(writeText.mock.calls[0][0]).toContain("Rate 100%");
  expect(writeText.mock.calls[0][0]).toContain("## Missing members\n\nNone");
});

it("shows bilingual content badges in Issues, searches by group and undoes a toggle", async () => {
  const { el, click, wait, search, toggleContent } = await mount();
  click("体验示例数据");
  await wait("table");
  const badges = () =>
    Array.from(
      document.querySelectorAll(".same-content"),
      (badge) => badge.textContent,
    );
  expect(badges()).toEqual(["相同内容 C001", "相同内容 C001"]);
  click("EN");
  click("Issues6");
  expect(badges()).toEqual(["Same content C001", "Same content C001"]);
  search("c001");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
  expect(el("tbody").textContent).toContain("李欣怡.pdf");
  expect(el("tbody").textContent).toContain("2024003/最终版(2).pdf");
  search("");
  toggleContent();
  expect(badges()).toEqual([]);
  expect(document.querySelectorAll("tbody tr")).toHaveLength(4);
  click("Undo");
  expect(badges()).toHaveLength(2);
});

it("enables comparison after separate imports with hashing disabled", async () => {
  const { el, click, wait, flushSync, window, toggleContent } = await mount();
  click("EN");
  toggleContent();
  const picker = document.querySelectorAll("input[type=file]")[1];
  for (const name of ["001.pdf", "002.pdf"]) {
    Object.defineProperty(picker, "files", {
      configurable: true,
      value: [new File(["%PDF-1.6"], name)],
    });
    flushSync(() =>
      picker.dispatchEvent(new window.Event("change", { bubbles: true })),
    );
    await expect.poll(() => el("tbody")?.textContent).toContain(name);
  }
  expect(el(".same-content")).toBeNull();
  toggleContent();
  await wait(".same-content");
  click("Issues2");
  expect(document.querySelectorAll(".same-content")).toHaveLength(2);
  click("Undo");
  expect(el(".same-content")).toBeNull();
});

it("loads demo, changes language, assigns a file, undoes, resets and pastes a roster", async () => {
  const { el, click, wait, flushSync, window } = await mount();
  click("体验示例数据");
  await wait("table");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(37);
  click("EN");
  click("Unmatched3");
  flushSync(() => el(".file").click());
  const select = el("dialog select") as HTMLSelectElement;
  flushSync(() => {
    select.selectedIndex = 1;
    select.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
  click("Undo");
  flushSync(() => el('[aria-label="ZIP options"]').click());
  expect(document.querySelectorAll("dialog .preview div")).toHaveLength(21);
  flushSync(() => el("dialog button").click());
  // Starting a real collection must not leave demo identities in the workspace.
  const picker = document.querySelectorAll("input[type=file]")[1];
  Object.defineProperty(picker, "files", {
    value: [new File(["%PDF-1.6"], "001.pdf")],
  });
  flushSync(() =>
    picker.dispatchEvent(new window.Event("change", { bubbles: true })),
  );
  await expect.poll(() => document.querySelectorAll("tbody tr").length).toBe(1);
  expect(el(".metrics strong").textContent).toBe("0");
  expect(el("table").textContent).toContain("001.pdf");
  click("Reset");
  click("Clear session");
  expect(el(".hero")).toBeTruthy();
  click("Paste text");
  const area = el("textarea");
  flushSync(() => {
    Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      "value",
    )!.set!.call(area, "001 张三\n002 李四");
    area.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  click("Preview");
  await wait("dialog fieldset:not([disabled]) select");
  click("Import · 2");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
});

it("supports ID/Name swap, duplicate-column warning, plain missing names copy, and review quick-jump", async () => {
  const { el, click, wait, flushSync, window } = await mount();
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  onTestFinished(() => {
    vi.restoreAllMocks();
  });

  click("EN");
  // Load demo and verify Review jump button and candidate quick-pick chip.
  click("Try demo data");
  await wait(".next-step button");
  expect(el(".next-step").textContent).toContain("2 files need manual review");
  click("Review now");
  expect(el(".tabs [aria-pressed=true]").textContent).toBe("Review2");
  const typoRow = Array.from(document.querySelectorAll(".file")).find((btn) =>
    btn.textContent?.includes("唐浩宇.pdf"),
  ) as HTMLButtonElement;
  flushSync(() => typoRow.click());
  const chip = Array.from(
    document.querySelectorAll<HTMLButtonElement>(".candidate-chips button"),
  ).find((btn) => btn.textContent?.includes("唐皓宇"));
  expect(chip).toBeTruthy();
  flushSync(() => chip!.click());
  expect(el(".tabs [aria-pressed=true]").textContent).toBe("Review1");

  click("Reset");
  click("Clear session");
  click("Paste text");
  click("Insert sample");
  expect((el("dialog textarea") as HTMLTextAreaElement).value).toContain(
    "2024001 张三",
  );
  click("Preview");
  await wait("dialog fieldset:not([disabled]) select");
  // Trigger duplicate column collision, clear it, then verify Swap ID / Name.
  const selects = () =>
    document.querySelectorAll<HTMLSelectElement>("dialog select");
  flushSync(() => {
    selects()[2].value = "0";
    selects()[2].dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  expect(el('dialog [role="status"]').textContent).toContain("same column");
  flushSync(() => {
    selects()[2].value = "1";
    selects()[2].dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  expect(el('dialog [role="status"]')).toBeNull();
  click("Swap ID / Name");
  expect(selects()[1].value).toBe("1");
  expect(selects()[2].value).toBe("0");
  click("Swap ID / Name");
  expect(selects()[1].value).toBe("0");
  expect(selects()[2].value).toBe("1");
  click("Import · 2");
  expect(el(".next-step").textContent).toContain("Roster ready (2 members)");
  expect(document.querySelectorAll("tbody tr")).toHaveLength(2);

  // Copy plain missing names from reminder menu.
  flushSync(() => el('[aria-label="Edit reminder"]').click());
  click("Copy names only");
  await wait(".toast");
  expect(writeText).toHaveBeenCalledWith("张三, 李四");
  expect(el(".toast").textContent).toBe("Copied 2 missing names");
});

it("splits allowed extensions on Chinese semicolons and enumeration commas in RulesForm", async () => {
  const { el, click, flushSync, window } = await mount();
  click("EN");
  click("Rules");
  const extInput = el('dialog input[placeholder="pdf, docx"]') as HTMLInputElement;
  flushSync(() => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    )!.set!.call(extInput, "pdf；docx、png，zip;JPG");
    extInput.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  click("Apply rules");
  click("Rules");
  expect((el('dialog input[placeholder="pdf, docx"]') as HTMLInputElement).value).toBe(
    "pdf, docx, png, zip, jpg",
  );
});
