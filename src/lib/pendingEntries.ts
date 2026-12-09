// Lets code that adds entries (paste-to-add) show them in the vault grid at
// once: a placeholder tile appears immediately and is swapped for the real
// entry when the upload finishes.
import type { EntryKind, EntryView } from "@/lib/types";

export type PendingEntry = { tempId: string; kind: EntryKind; label: string; previewUrl?: string };

type Events = {
  "stilizati:pending": PendingEntry;
  "stilizati:added": { tempId: string; view: EntryView | null };
  "stilizati:failed": { tempId: string };
};

export function emit<K extends keyof Events>(name: K, detail: Events[K]) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function listen<K extends keyof Events>(name: K, fn: (detail: Events[K]) => void) {
  const handler = (e: Event) => fn((e as CustomEvent<Events[K]>).detail);
  window.addEventListener(name, handler);
  return () => window.removeEventListener(name, handler);
}
