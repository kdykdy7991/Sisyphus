export function mountAutoHideHeader(slot) {
  const mast = slot.querySelector(".mast");
  const edge = slot.querySelector(".mast-edge");
  const controller = new AbortController();
  const { signal } = controller;
  let scrolled = false;
  let reveal;
  let hideTimer;
  let pressed = false;

  function update() {
    const focused = document.activeElement;
    const protectedControl = pressed || focused?.matches(".search-field input, select");
    const hold = protectedControl && !slot.classList.contains("is-hidden");
    slot.classList.toggle("is-revealed", Boolean(reveal));
    slot.classList.toggle("is-hidden", scrolled && !reveal && !hold && !mast.contains(focused));
  }

  function onScroll() {
    if (scrollY <= 0) {
      scrolled = false;
      reveal = undefined;
      clearTimeout(hideTimer);
    } else if (scrollY >= 12) {
      scrolled = true;
    }
    if (reveal === "touch") reveal = undefined;
    update();
  }

  edge.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse") return;
    reveal = "mouse";
    update();
  }, { signal });
  edge.addEventListener("click", (event) => {
    if (event.pointerType === "mouse") return;
    reveal = "touch";
    update();
  }, { signal });
  slot.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") clearTimeout(hideTimer);
  }, { signal });
  slot.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse" || reveal !== "mouse") return;
    hideTimer = setTimeout(() => {
      reveal = undefined;
      update();
    }, 600);
  }, { signal });
  document.addEventListener("pointerdown", (event) => {
    pressed = mast.contains(event.target);
    if (reveal === "touch" && !slot.contains(event.target)) reveal = undefined;
    update();
  }, { signal });
  for (const type of ["pointerup", "pointercancel"]) {
    window.addEventListener(type, () => {
      pressed = false;
      update();
    }, { signal });
  }
  document.addEventListener("focusin", update, { signal });
  document.addEventListener("focusout", () => queueMicrotask(update), { signal });
  window.addEventListener("scroll", onScroll, { passive: true, signal });
  onScroll();

  return () => {
    clearTimeout(hideTimer);
    controller.abort();
  };
}
