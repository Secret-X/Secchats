import { isReplyText } from "../messaging/protocol";

export type LibraryKind = "reply" | "note";
export type LibraryEntry = { id: string; label: string; text: string };
export type LibraryChange =
  | { type: "save"; entry: LibraryEntry }
  | { type: "delete"; id: string }
  | { type: "clear" };

export const TEXT_LIMIT = { reply: 1000, note: 4000 };
export const LABEL_LIMIT = 60;
export const ITEM_LIMIT = 100;

function validEntry(value: unknown, kind: LibraryKind): value is LibraryEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as LibraryEntry;
  return (
    typeof entry.id === "string" &&
    /^[0-9a-f-]{36}$/.test(entry.id) &&
    typeof entry.label === "string" &&
    entry.label.trim() !== "" &&
    entry.label.length <= LABEL_LIMIT &&
    !/\p{Cc}/u.test(entry.label) &&
    (kind === "reply"
      ? isReplyText(entry.text)
      : typeof entry.text === "string" &&
        entry.text.trim() !== "" &&
        entry.text.length <= TEXT_LIMIT.note &&
        !/\p{Cc}/u.test(entry.text.replace(/[\t\n]/g, "")))
  );
}

// Read and compare inside the write transaction so another dashboard cannot lose edits.
export function entries(
  kind: LibraryKind,
  edit?: { previous: LibraryEntry[]; change: LibraryChange },
) {
  return new Promise<LibraryEntry[]>((resolve, reject) => {
    const open = indexedDB.open("chatshade.tools", 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("reply", { keyPath: "id" });
      open.result.createObjectStore("note", { keyPath: "id" });
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      let tx: IDBTransaction;
      try {
        tx = db.transaction(kind, edit ? "readwrite" : "readonly");
      } catch (error) {
        reject(error);
        return;
      } finally {
        db.close();
      }
      const store = tx.objectStore(kind);
      const request = store.getAll(undefined, ITEM_LIMIT + 1);
      let items: LibraryEntry[];
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve(items);
      request.onsuccess = () => {
        try {
          if (
            request.result.length > ITEM_LIMIT ||
            !request.result.every((item) => validEntry(item, kind))
          ) {
            throw new Error("INVALID_STORE");
          }
          items = request.result;
          if (!edit) return;
          const { previous, change } = edit;
          if (
            previous.length !== items.length ||
            items.some((item, i) => {
              const old = previous[i];
              return (
                !old || item.id !== old.id || item.label !== old.label || item.text !== old.text
              );
            })
          )
            throw new Error("STALE_LIST");

          if (change.type === "clear") {
            store.clear();
          } else if (change.type === "delete") {
            store.delete(change.id);
          } else {
            const { entry } = change;
            if (!validEntry(entry, kind)) throw new Error("INVALID_ENTRY");
            if (
              kind === "reply" &&
              items.some(
                (item) =>
                  item.id !== entry.id && item.label.toLowerCase() === entry.label.toLowerCase(),
              )
            ) {
              throw new Error("DUPLICATE_REPLY");
            }
            if (items.length >= ITEM_LIMIT && !items.some((item) => item.id === entry.id))
              throw new Error("FULL");
            store.put(entry);
          }
          const updated = store.getAll();
          updated.onsuccess = () => {
            items = updated.result;
          };
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
    };
  });
}

export function listReplies() {
  return entries("reply");
}
