import { CHAT_SELECTORS, TOOL_SELECTORS as selectors } from "../compatibility/selectors";

export function rendered(element: Element) {
  return element.checkVisibility?.({
    checkOpacity: true,
    checkVisibilityCSS: true,
    contentVisibilityAuto: true,
  });
}

export function activeModals() {
  return [...document.querySelectorAll(selectors.modal)].filter(
    (node) => node.matches(":modal") || rendered(node),
  );
}

export function visible(element: HTMLElement) {
  if (element.closest(selectors.hidden) || !rendered(element)) return false;
  const rect = element.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < window.innerHeight &&
    rect.left < window.innerWidth
  );
}

function focusedComposer() {
  const editor = document.activeElement;
  const selection = document.getSelection();
  if (
    document.hidden ||
    !(editor instanceof HTMLElement) ||
    !editor.isContentEditable ||
    !editor.matches(selectors.composer) ||
    document.querySelectorAll(CHAT_SELECTORS.chat).length !== 1 ||
    activeModals().length ||
    editor.closest(selectors.notComposer) ||
    !visible(editor) ||
    selection?.rangeCount !== 1 ||
    !editor.contains(selection.anchorNode) ||
    !editor.contains(selection.focusNode)
  )
    return null;
  return editor;
}

function viewerImage() {
  if (document.hidden) return null;
  let current: HTMLImageElement | null = null;
  const modals = activeModals();
  for (const viewer of document.querySelectorAll(selectors.viewer)) {
    if (viewer.closest(selectors.viewOnce) || viewer.querySelector(selectors.viewOnce)) continue;
    for (const image of viewer.querySelectorAll("img")) {
      if (
        modals.some((modal) => !modal.contains(image)) ||
        image.closest(selectors.inlineMedia) ||
        !image.complete ||
        !image.naturalWidth ||
        !visible(image)
      )
        continue;
      // During gallery transitions the active image can be ambiguous.
      if (current && current !== image) return null;
      current = image;
    }
  }
  return current;
}

export class ChatTools {
  private rotation?: { image: HTMLImageElement; value: string; priority: string; turns: number };
  private readonly observer = new MutationObserver((changes) => {
    const image = this.rotation?.image;
    if (!image) return;
    if (
      !image.isConnected ||
      !visible(image) ||
      !image.closest(selectors.viewer) ||
      changes.some(
        (change) =>
          change.type === "attributes" ||
          Array.from(change.removedNodes).some((node) => node.contains(image)),
      )
    )
      this.stop();
  });

  get canInsert() {
    return focusedComposer() !== null;
  }

  get canRotate() {
    return viewerImage() !== null;
  }

  insertReply(text: string) {
    const editor = focusedComposer();
    if (!editor) return false;
    // Chromium's native edit preserves undo. Confirm the edit, not just command availability.
    let inserted = false;
    const confirm = (event: Event) => {
      if (event.isTrusted && event.target === editor) inserted = true;
    };
    editor.addEventListener("input", confirm, true);
    try {
      document.execCommand("insertText", false, text);
      return inserted;
    } catch {
      return false;
    } finally {
      editor.removeEventListener("input", confirm, true);
    }
  }

  rotate() {
    const image = viewerImage();
    if (!image) return false;
    if (this.rotation?.image !== image) {
      this.stop();
      this.rotation = {
        image,
        value: image.style.getPropertyValue("rotate"),
        priority: image.style.getPropertyPriority("rotate"),
        turns: 0,
      };
      // A responsive <picture> can replace the displayed resource without changing img.src.
      image.addEventListener("load", this.onImageLoad);
      this.observer.observe(image, {
        attributeFilter: [
          "src",
          "srcset",
          "sizes",
          "data-id",
          "data-view-once",
          "hidden",
          "aria-hidden",
        ],
      });
      // Watch direct ancestors only while rotated; no page-wide subtree listener.
      for (let parent = image.parentElement; parent; parent = parent.parentElement) {
        this.observer.observe(parent, {
          childList: true,
          attributeFilter: [
            "data-id",
            "data-testid",
            "data-animate-media-viewer",
            "data-view-once",
            "hidden",
            "aria-hidden",
          ],
        });
      }
    }
    if (++this.rotation.turns === 4) this.stop();
    else image.style.setProperty("rotate", this.rotation.turns * 90 + "deg", "important");
    return true;
  }

  private readonly onImageLoad = () => this.stop();

  stop() {
    this.observer.disconnect();
    if (!this.rotation) return;
    const { image, value, priority } = this.rotation;
    image.removeEventListener("load", this.onImageLoad);
    image.style.setProperty("rotate", value, priority);
    this.rotation = undefined;
  }
}
