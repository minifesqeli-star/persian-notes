export const phoneLayout =
  "(max-width: 480px), (pointer: coarse) and (max-width: 980px) and (max-height: 480px)";

// iOS Safari can shrink only the visual viewport while a form is being edited.
// Keep fixed drawers inside that viewport without resizing the page on pinch zoom.
export function watchPhoneKeyboard() {
  const view = window.visualViewport;
  if (!view) return;
  const phone = window.matchMedia(phoneLayout);
  const root = document.documentElement;
  let frame = 0;
  function reset() {
    if (!root.hasAttribute("data-keyboard")) return;
    root.removeAttribute("data-keyboard");
    root.style.removeProperty("--visible-height");
    root.style.removeProperty("--visible-top");
  }
  function update() {
    frame = 0;
    const field = document.activeElement;
    if (
      !phone.matches ||
      !view ||
      Math.abs(view.scale - 1) > 0.02 ||
      window.innerHeight - view.height < 100 ||
      !field?.matches("textarea, input, [contenteditable=true]")
    ) {
      reset();
      return;
    }
    const height = Math.round(view.height) + "px";
    const resized = root.style.getPropertyValue("--visible-height") !== height;
    root.setAttribute("data-keyboard", "");
    root.style.setProperty("--visible-height", height);
    root.style.setProperty("--visible-top", Math.round(view.offsetTop) + "px");
    if (resized && field.closest("dialog")) {
      field.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  view.addEventListener("resize", schedule);
  view.addEventListener("scroll", schedule);
  document.addEventListener("focusin", schedule);
  document.addEventListener("focusout", schedule);
  phone.addEventListener("change", schedule);
  schedule();
  return () => {
    cancelAnimationFrame(frame);
    view.removeEventListener("resize", schedule);
    view.removeEventListener("scroll", schedule);
    document.removeEventListener("focusin", schedule);
    document.removeEventListener("focusout", schedule);
    phone.removeEventListener("change", schedule);
    reset();
  };
}
