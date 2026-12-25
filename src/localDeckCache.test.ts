import { afterEach, describe, expect, it, vi } from "vitest";
import { saveLocalDeckCopy } from "./localDeckCache";

function fakeStorage(budget: number) {
  const map = new Map<string, string>();
  const used = () => {
    let total = 0;
    for (const [k, v] of map) total += k.length + v.length;
    return total;
  };
  return {
    map,
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      const previous = map.has(k) ? k.length + map.get(k)!.length : 0;
      if (used() - previous + k.length + v.length > budget)
        throw new Error("QuotaExceededError");
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saveLocalDeckCopy", () => {
  it("writes directly when there is room", () => {
    const storage = fakeStorage(10_000);
    vi.stubGlobal("localStorage", storage);
    expect(saveLocalDeckCopy("vhslide-cloud-deck:a", "x".repeat(100))).toBe(
      true,
    );
    expect(storage.map.get("vhslide-cloud-deck:a")).toHaveLength(100);
  });

  it("evicts other cloud decks' copies and retries when full", () => {
    const storage = fakeStorage(1_000);
    vi.stubGlobal("localStorage", storage);
    storage.setItem("vhslide-cloud-deck:old", "y".repeat(700));
    storage.setItem("vhslide-deck-v1", "z".repeat(100));
    expect(saveLocalDeckCopy("vhslide-cloud-deck:new", "x".repeat(500))).toBe(
      true,
    );
    // The other cloud deck's cache is gone; the local-only deck stays.
    expect(storage.map.has("vhslide-cloud-deck:old")).toBe(false);
    expect(storage.map.get("vhslide-deck-v1")).toHaveLength(100);
    expect(storage.map.get("vhslide-cloud-deck:new")).toHaveLength(500);
  });

  it("reports failure when it still does not fit after eviction", () => {
    const storage = fakeStorage(300);
    vi.stubGlobal("localStorage", storage);
    storage.setItem("vhslide-cloud-deck:old", "y".repeat(100));
    expect(saveLocalDeckCopy("vhslide-cloud-deck:new", "x".repeat(500))).toBe(
      false,
    );
    expect(storage.map.has("vhslide-cloud-deck:new")).toBe(false);
  });
});
