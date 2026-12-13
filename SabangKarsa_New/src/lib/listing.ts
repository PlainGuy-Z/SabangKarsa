import { API_URL } from "./api";

// Values the server accepts. Only the labels shown to people are translated.
export const RENTAL_TYPES = ["mobil", "motor", "driver"] as const;
export const PENGINAPAN_TYPES = ["hotel", "villa", "guest house", "resort", "homestay", "boutique hotel", "inn", "motel"] as const;

// The server holds back seller contacts from visitors, so reads must carry the session.
export function fetchListing(path: string): Promise<Response> {
  return fetch(`${API_URL}/${path}`, { credentials: "include" });
}

// fetch resolves on 4xx and 5xx, so a rejected save must be turned into an error here.
export async function saveListing(path: string, method: "POST" | "PUT", body?: FormData): Promise<void> {
  const response = await fetch(`${API_URL}/${path}`, { method, credentials: "include", body });
  if (response.ok) return;
  const data = await response.json().catch(() => null);
  throw new Error(data?.error || data?.message || `HTTP ${response.status}`);
}
