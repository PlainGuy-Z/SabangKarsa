import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useIsFetching } from "@tanstack/react-query";

const MIN_MS = 2000;
// A request that never answers must not lock the screen; the page shows its own state after this.
const MAX_MS = 15_000;
// Data is requested a moment after a page appears, so "nothing loading" has to hold briefly.
const SETTLE_MS = 100;
const EXCLUDED = ["/login", "/register"];

// The transition lasts at least MIN_MS, and longer while the new page is still loading.
export function usePageTransition(codePending: boolean) {
  const { pathname } = useLocation();
  const [view, setView] = useState({ path: pathname, visit: 0, active: false });
  if (view.path !== pathname) {
    const active = !EXCLUDED.includes(pathname) && !EXCLUDED.includes(view.path);
    setView({ path: pathname, visit: view.visit + 1, active });
  }
  const { visit, active } = view;

  const busy = useIsFetching() > 0 || codePending;
  const [waitedVisit, setWaitedVisit] = useState(0);
  const [settled, setSettled] = useState(false);
  const finish = useCallback(() => setView((current) => ({ ...current, active: false })), []);

  useEffect(() => {
    if (!active) return;
    const least = setTimeout(() => setWaitedVisit(visit), MIN_MS);
    const most = setTimeout(finish, MAX_MS);
    return () => {
      clearTimeout(least);
      clearTimeout(most);
    };
  }, [visit, active, finish]);

  useEffect(() => {
    if (busy) {
      setSettled(false);
      return;
    }
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [busy]);

  const ready = settled && !busy;
  useEffect(() => {
    if (active && waitedVisit === visit && ready) finish();
  }, [active, waitedVisit, visit, ready, finish]);

  return { active, visit, ready };
}
