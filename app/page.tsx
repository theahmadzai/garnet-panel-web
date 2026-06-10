"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type AppInfo, type Quota, type User } from "@/lib/api";

const STATUS: Record<string, [string, string]> = {
  running: ["up", "running"],
  pending: ["", "starting"],
  building: ["bld", "building"],
  "build-failed": ["err", "build failed"],
};

function fmtMem(bytes: number): string {
  if (bytes >= 1024 ** 3) {
    return `${(bytes / 1024 ** 3).toFixed(1).replace(/\.0$/, "")} GiB`;
  }
  return `${Math.round(bytes / 1024 ** 2)} MiB`;
}

function fmtCpu(m: number): string {
  return (m / 1000).toFixed(2).replace(/\.?0+$/, "");
}

function Meter({ label, used, hard, fmt }: { label: string; used: number;
    hard: number; fmt: (n: number) => string }) {
  const pct = hard ? Math.min(100, (100 * used) / hard) : 0;
  const cls = pct >= 95 ? "full" : pct >= 75 ? "high" : "";
  return (
    <div className="meter">
      <div className="lbl">
        <span>{label}</span>
        <b>{fmt(used)} / {fmt(hard)}</b>
      </div>
      <div className="bar"><i className={cls}
        style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function AppCard({ app, onDelete, onRebuild, onLogs }: { app: AppInfo;
    onDelete: () => void; onRebuild: () => void; onLogs: () => void }) {
  const [cls, label] = STATUS[app.status] ?? ["", app.status];
  const host = typeof window === "undefined" ? "" : location.hostname;
  return (
    <div className="card">
      <div className="top">
        <i className={`dot ${cls}`} />
        <b>{app.name}</b>
        <em>{label}</em>
      </div>
      <div className="img">
        {app.repo
          ? <>{app.repo} @ {app.branch}{app.sha && <> &middot; #{app.sha}</>}</>
          : app.image}
      </div>
      <div className="specs">
        {app.cpu} vCPU &middot; {app.memory}
        {app.disk && <> &middot; {app.disk} disk</>}
        {" "}&middot; {app.ready}/{app.replicas} ready
      </div>
      <div className="row">
        {app.nodePort
          ? <a href={`http://${host}:${app.nodePort}`} target="_blank"
              rel="noreferrer">:{app.nodePort} &#8599;</a>
          : <span style={{ marginRight: "auto" }} />}
        {app.repo && (
          <>
            <button className="small" onClick={onLogs}>logs</button>
            <button className="small" onClick={onRebuild}>rebuild</button>
          </>
        )}
        <button className="small danger" onClick={onDelete}>delete</button>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [me, setMe] = useState<User | null>(null);
  const [namespaces, setNamespaces] = useState<string[]>([]);
  const [ns, setNs] = useState("");
  const [apps, setApps] = useState<AppInfo[]>([]);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [srcKind, setSrcKind] = useState<"image" | "git">("image");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [logApp, setLogApp] = useState("");
  const [logText, setLogText] = useState("");
  const nsRef = useRef(ns);
  nsRef.current = ns;

  const refresh = useCallback(async (target?: string) => {
    const current = target ?? nsRef.current;
    if (!current) {
      setApps([]);
      setQuota(null);
      return;
    }
    try {
      const data = await api<{ apps: AppInfo[]; quota: Quota | null }>(
        "GET", `/api/namespaces/${current}/apps`);
      setApps(data.apps);
      setQuota(data.quota);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadNamespaces = useCallback(async (preferred?: string) => {
    const data = await api<{ namespaces: string[] }>(
      "GET", "/api/namespaces");
    setNamespaces(data.namespaces);
    const pick = preferred && data.namespaces.includes(preferred)
      ? preferred
      : data.namespaces[0] ?? "";
    setNs(pick);
    await refresh(pick);
  }, [refresh]);

  useEffect(() => {
    api<{ user: User }>("GET", "/api/auth/me")
      .then(({ user }) => {
        setMe(user);
        return loadNamespaces();
      })
      .catch(() => router.push("/login"));
  }, [loadNamespaces, router]);

  useEffect(() => {
    const id = setInterval(() => void refresh(), 8000);
    return () => clearInterval(id);
  }, [refresh]);

  async function newNamespace() {
    const name = prompt("Namespace name (lowercase, dashes):");
    if (!name) return;
    try {
      await api("POST", "/api/namespaces", { name: name.trim() });
      await loadNamespaces(name.trim());
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  async function deploy(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!ns) {
      setFormError("create a namespace first");
      return;
    }
    const form = ev.currentTarget;
    const f = new FormData(form);
    const portRaw = String(f.get("port") ?? "").trim();
    const body: Record<string, unknown> = {
      name: String(f.get("name") ?? "").trim(),
      port: portRaw ? parseInt(portRaw, 10) : null,
      cpu: f.get("cpu"),
      memory: f.get("memory"),
      disk: f.get("disk"),
      env: f.get("env"),
    };
    if (srcKind === "git") {
      body.source = {
        repo: String(f.get("repo") ?? "").trim(),
        branch: String(f.get("branch") ?? "").trim() || "main",
        dockerfile: String(f.get("dockerfile") ?? "").trim() || "Dockerfile",
        token: f.get("token"),
      };
    } else {
      body.image = String(f.get("image") ?? "").trim();
    }
    setBusy(true);
    setFormError("");
    try {
      await api("POST", `/api/namespaces/${ns}/apps`, body);
      setShowForm(false);
      form.reset();
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function delApp(name: string) {
    if (!confirm(`Delete ${name} and its data?`)) return;
    try {
      await api("DELETE", `/api/namespaces/${ns}/apps/${name}`);
      await refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  async function rebuild(name: string) {
    try {
      await api("POST", `/api/namespaces/${ns}/apps/${name}/rebuild`);
      await refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  async function loadLogs(name: string) {
    setLogApp(name);
    setLogText("loading...");
    const res = await fetch(`/api/namespaces/${ns}/apps/${name}/logs`);
    setLogText(await res.text());
  }

  async function logout() {
    await api("POST", "/api/auth/logout");
    router.push("/login");
  }

  if (!me) return null;

  return (
    <main>
      <header>
        <h1><span>&#9650;</span> garnet panel</h1>
        <span className="who">{me.email}{me.isAdmin && " (admin)"}</span>
        <select value={ns} onChange={(ev) => {
          setNs(ev.target.value);
          void refresh(ev.target.value);
        }}>
          {namespaces.length === 0 && <option value="">no namespaces</option>}
          {namespaces.map((n) => <option key={n}>{n}</option>)}
        </select>
        <button className="ghost" onClick={newNamespace}>+ namespace</button>
        <button className="ghost" onClick={logout}>log out</button>
      </header>

      <h2>Namespace quota</h2>
      <div className="meters">
        {quota && (
          <>
            <Meter label="vCPU" used={quota.cpu.used} hard={quota.cpu.hard}
              fmt={fmtCpu} />
            <Meter label="RAM" used={quota.memory.used}
              hard={quota.memory.hard} fmt={fmtMem} />
            <Meter label="Disk" used={quota.storage.used}
              hard={quota.storage.hard} fmt={fmtMem} />
          </>
        )}
      </div>

      <h2 className="headrow">
        Containers
        <button className="primary"
          onClick={() => setShowForm(!showForm)}>Deploy container</button>
      </h2>

      {showForm && (
        <form className="deploy" onSubmit={deploy}>
          <label>Name
            <input name="name" placeholder="my-app" required /></label>
          <label>Deploy from
            <select value={srcKind} onChange={(ev) =>
              setSrcKind(ev.target.value as "image" | "git")}>
              <option value="image">Container image</option>
              <option value="git">GitHub repo (Dockerfile)</option>
            </select></label>
          <label>Port (optional)
            <input name="port" type="number" min={1} max={65535}
              placeholder="80" /></label>

          {srcKind === "image" ? (
            <label className="wide">Image
              <input name="image" placeholder="nginx:1.27" required /></label>
          ) : (
            <>
              <label>Repo URL
                <input name="repo"
                  placeholder="https://github.com/you/app" required /></label>
              <label>Branch
                <input name="branch" placeholder="main" /></label>
              <label>Dockerfile path
                <input name="dockerfile" placeholder="Dockerfile" /></label>
              <label className="wide">
                Access token (private repos only, stored as a cluster secret)
                <input name="token" type="password"
                  autoComplete="off" /></label>
            </>
          )}

          <label>vCPU
            <select name="cpu" defaultValue="500m">
              <option value="250m">0.25 vCPU</option>
              <option value="500m">0.5 vCPU</option>
              <option value="1">1 vCPU</option>
              <option value="2">2 vCPU</option>
            </select></label>
          <label>RAM
            <select name="memory" defaultValue="512Mi">
              <option>256Mi</option>
              <option>512Mi</option>
              <option>1Gi</option>
              <option>2Gi</option>
              <option>4Gi</option>
            </select></label>
          <label>Disk (mounted at /data)
            <select name="disk" defaultValue="">
              <option value="">none</option>
              <option>5Gi</option>
              <option>10Gi</option>
              <option>20Gi</option>
            </select></label>
          <label className="wide">Environment (KEY=value, one per line)
            <textarea name="env" rows={3} spellCheck={false} /></label>
          <div className="actions">
            <button className="primary" disabled={busy}>Deploy</button>
            <button className="ghost" type="button"
              onClick={() => setShowForm(false)}>Cancel</button>
            {formError && <span className="err">{formError}</span>}
          </div>
        </form>
      )}

      {apps.length === 0 ? (
        <div className="empty">
          {ns ? "No containers in this namespace yet."
              : "Create a namespace to get started."}
        </div>
      ) : (
        <div className="grid">
          {apps.map((app) => (
            <AppCard key={app.name} app={app}
              onDelete={() => void delApp(app.name)}
              onRebuild={() => void rebuild(app.name)}
              onLogs={() => void loadLogs(app.name)} />
          ))}
        </div>
      )}

      {logApp && (
        <div className="logwrap" onClick={(ev) => {
          if (ev.target === ev.currentTarget) setLogApp("");
        }}>
          <div className="logbox">
            <div className="head">
              <b>{logApp} -- build log</b>
              <button className="small"
                onClick={() => void loadLogs(logApp)}>refresh</button>
              <button className="small"
                onClick={() => setLogApp("")}>close</button>
            </div>
            <div className="logtext">{logText}</div>
          </div>
        </div>
      )}
    </main>
  );
}
