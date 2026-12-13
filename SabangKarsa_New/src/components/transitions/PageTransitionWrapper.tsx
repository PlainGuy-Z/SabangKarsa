import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { TransitionPage } from "../../pages/TransitionPage";
import { usePageTransition } from "@/hooks/usePageTransition";

// Shown while a page's code is on its way; it also tells the transition to keep waiting.
function PageLoading({ onPending }: { onPending: (pending: boolean) => void }) {
  useEffect(() => {
    onPending(true);
    return () => onPending(false);
  }, [onPending]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-emerald-600" />
    </div>
  );
}

export function PageTransitionWrapper({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [codePending, setCodePending] = useState(false);
  const { active, visit, ready } = usePageTransition(codePending);

  useEffect(() => {
    if (!active) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [active, visit]);

  return (
    <>
      {/* The new page loads underneath, so the overlay can wait for its data. */}
      <div className="contents" inert={active}>
        <Suspense key={pathname} fallback={<PageLoading onPending={setCodePending} />}>
          {children}
        </Suspense>
      </div>
      {active && (
        <div className="relative z-[9999]">
          <TransitionPage key={visit} targetPage={pathname} ready={ready} />
        </div>
      )}
    </>
  );
}
