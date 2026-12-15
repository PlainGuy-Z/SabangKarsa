import { API_URL } from "./api";

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

// fetch resolves on 4xx and 5xx, so a refused read must be turned into an error here.
export async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new HttpError(response.status, data?.error || data?.message || `HTTP ${response.status}`);
  }
  return data as T;
}

// Only the server saying "no such thing" means missing. Being rate limited (429), a server error or
// no connection means "try again", not "it is gone".
export const isMissing = (error: unknown): boolean =>
  error instanceof HttpError && (error.status === 404 || error.status === 400);

export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  return readResponse<T>(await fetch(`${API_URL}/${path}`, { credentials: "include", signal }));
}

export function toQuery(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(name, String(value));
  }
  return query.toString();
}
