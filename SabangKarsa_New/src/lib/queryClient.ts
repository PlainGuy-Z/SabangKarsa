import { QueryClient } from "@tanstack/react-query";
import { HttpError } from "./http";
import { onSessionChange } from "./session";

// How often dashboards read their data again by themselves, while the tab is in view.
export const SYNC_INTERVAL = 60_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // A refusal will not change by asking again.
      retry: (failures, error) => failures < 2 && !(error instanceof HttpError && error.status < 500),
    },
  },
});

// Cached answers belong to one account and must not outlive it, in this tab or another.
onSessionChange(() => queryClient.clear());
window.addEventListener("storage", (event) => {
  if (event.key === "user" || event.key === null) queryClient.clear();
});
