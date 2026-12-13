import { lazy, type ComponentType } from "react";

const RELOADED_AT = "chunk-reloaded-at";

// Code for a page is fetched when the page is opened.
export function lazyPage<M>(load: () => Promise<M>, pick: (module: M) => ComponentType) {
  return lazy(async () => {
    try {
      return { default: pick(await load()) };
    } catch (error) {
      // After a deploy an open tab may ask for files that are gone; one reload gets the new list.
      // The time limit stops a reload loop when the network is what failed.
      if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT)) < 30_000) throw error;
      sessionStorage.setItem(RELOADED_AT, String(Date.now()));
      window.location.reload();
      return new Promise<never>(() => {});
    }
  });
}
