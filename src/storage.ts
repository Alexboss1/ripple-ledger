import type { Ledger } from "./ledger.js";
import { deserializeLedger } from "./serialize.js";
import type { DeserializeResult, StorageAdapter } from "./types.js";

/** In-memory adapter — tests, servers, and the reference implementation. */
export function memoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    get: (key) => map.get(key) ?? null,
    set: (key, value) => void map.set(key, value),
    delete: (key) => void map.delete(key),
  };
}

/**
 * Adapter over any Web Storage-like object (e.g. `localStorage` in a
 * browser). Pass the object in; this library never touches globals.
 */
export function webStorageAdapter(storage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}): StorageAdapter {
  return {
    get: (key) => storage.getItem(key),
    set: (key, value) => storage.setItem(key, value),
    delete: (key) => storage.removeItem(key),
  };
}

export function saveLedger(adapter: StorageAdapter, key: string, ledger: Ledger): void {
  adapter.set(key, ledger.serialize());
}

/** Returns null when nothing is stored under `key`. */
export function loadLedger(adapter: StorageAdapter, key: string): DeserializeResult | null {
  const raw = adapter.get(key);
  return raw === null ? null : deserializeLedger(raw);
}
