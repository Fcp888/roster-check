import { it, expect } from "vitest";
import { JSDOM } from "jsdom";

import App from "../src/App";
it("loads demo, changes language, assigns a file, undoes, resets and pastes a roster", async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const { window } = dom;
  Object.assign(globalThis, { window, document: window.document });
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
  try {
    flushSync(() => root.render(<App />));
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
    await expect
      .poll(() => document.querySelectorAll("tbody tr").length)
      .toBe(1);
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
  } finally {
    root.unmount();
    window.close();
  }
});
