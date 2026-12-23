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
  return { el, click, wait, flushSync, window, toggleContent };
}

it("shows bilingual content badges in Issues, searches by group and undoes a toggle", async () => {
  const { el, click, wait, flushSync, window, toggleContent } = await mount();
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
  const search = (value: string) =>
    flushSync(() => {
      const input = el("input[type=search]");
      Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, value);
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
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
