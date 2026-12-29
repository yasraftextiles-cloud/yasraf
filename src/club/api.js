import { supabase } from "../lib/supabase";
import { useState, useEffect, useMemo } from "react";
export const money = (n) =>
  n == null ? "Unavailable" : "PKR " + Number(n).toLocaleString("en-PK");
export const date = (n) =>
  n
    ? new Date(n).toLocaleDateString("en-GB", { timeZone: "Asia/Karachi" })
    : "—";
export async function read(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}
export const rpc = (name, args) => read(supabase.rpc("club_" + name, args));
export const table = (name) => supabase.from("club_" + name);
export function useClubCatalog(items, uid) {
  const [offer, set] = useState(null);
  useEffect(() => {
    if (!uid) {
      set(null);
      return;
    }
    let live = true,
      serial = 0;
    async function refresh() {
      const id = ++serial;
      let prices = null;
      try {
        prices = (await rpc("status")).prices;
      } catch {}
      if (live && serial === id)
        set((prev) =>
          prev?.uid === uid &&
          JSON.stringify(prev.prices) === JSON.stringify(prices)
            ? prev
            : { uid, prices },
        );
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [uid]);
  return useMemo(
    () =>
      uid && offer?.uid === uid && offer.prices
        ? items.map((p) =>
            offer.prices[p.id] ? { ...p, clubPrice: offer.prices[p.id] } : p,
          )
        : items,
    [items, uid, offer],
  );
}
export function useLoad(load, key) {
  const [state, set] = useState({}),
    [tick, retry] = useState(0);
  useEffect(() => {
    let live = true;
    set({});
    load()
      .then((data) => {
        if (live) set({ data });
      })
      .catch((e) => {
        if (live) set({ error: e.message });
      });
    return () => {
      live = false;
    };
  }, [key, tick]);
  return { ...state, reload: () => retry((v) => v + 1) };
}
export async function receipt(file) {
  if (!file?.size || file.size > 5242880)
    throw Error("Select a receipt up to 5 MB.");
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const types = [
    ["image/jpeg", "jpg", [255, 216, 255]],
    ["image/png", "png", [137, 80, 78, 71, 13, 10, 26, 10]],
    ["application/pdf", "pdf", [37, 80, 68, 70, 45]],
  ];
  const match = types.find(
    ([mime, , sig]) =>
      file.type === mime && sig.every((b, i) => bytes[i] === b),
  );
  if (!match) throw Error("Select a valid JPG, PNG or PDF receipt.");
  return match[1];
}
