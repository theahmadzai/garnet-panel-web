"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = new FormData(ev.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("POST", `/api/auth/${mode}`, {
        email: form.get("email"),
        password: form.get("password"),
      });
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <form className="auth" onSubmit={submit}>
        <h1><span style={{ color: "var(--accent)" }}>&#9650;</span>{" "}
          garnet panel</h1>
        <input name="email" type="email" placeholder="email" required />
        <input name="password" type="password" placeholder="password"
          minLength={8} required />
        <button className="primary" disabled={busy}>
          {mode === "login" ? "Log in" : "Create account"}
        </button>
        {error && <span className="err">{error}</span>}
        <span className="swap">
          {mode === "login" ? (
            <>No account?{" "}
              <a onClick={() => setMode("register")}>Register</a></>
          ) : (
            <>Have an account?{" "}
              <a onClick={() => setMode("login")}>Log in</a></>
          )}
        </span>
      </form>
    </main>
  );
}
