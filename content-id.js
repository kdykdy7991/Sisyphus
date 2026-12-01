import { idPattern } from "./content-links.js";
import { icon } from "./icons.js";

export function contentId(id) {
  if (typeof id !== "string" || !idPattern.test(id)) return "";
  return `<button class="content-id" type="button" data-copy-id="${id}" aria-label="复制内容 ID ${id}">
    <span class="id-label" aria-hidden="true">ID</span><code>${id}</code>${icon("copy", 14)}
    <span class="id-copy-feedback" aria-hidden="true"></span>
  </button>`;
}

export async function writeClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const active = document.activeElement;
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    field.style.cssText = "position:fixed;inset:0 auto auto 0;opacity:0";
    document.body.append(field);
    try {
      field.select();
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      field.remove();
      if (document.activeElement === document.body) active?.focus({ preventScroll: true });
    }
  }
}
