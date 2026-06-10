export interface AppInfo {
  name: string;
  image: string;
  cpu: string;
  memory: string;
  disk: string;
  ready: number;
  replicas: number;
  nodePort: number | null;
  created: string;
  status: "running" | "pending" | "building" | "build-failed";
  sha: string;
  repo: string | null;
  branch: string | null;
}

export interface Quota {
  cpu: { used: number; hard: number };
  memory: { used: number; hard: number };
  storage: { used: number; hard: number };
}

export interface User {
  id: number;
  email: string;
  isAdmin: boolean;
}

export async function api<T = unknown>(method: string, path: string,
                                       body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? res.statusText);
  }
  return data as T;
}
