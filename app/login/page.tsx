"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sb } from "@/lib/supabase";
import AuthShell from "@/components/AuthShell";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(location.search).get("inativo")) setMsg("Seu acesso está desativado. Fale com o administrador.");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setMsg("E-mail ou senha incorretos.");
    router.replace("/");
  }

  return (
    <AuthShell title="Entrar">
      <form onSubmit={submit} className="space-y-3">
        <input className="input" type="email" placeholder="seu@email.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" type="password" placeholder="Senha" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {msg && <p className="text-xs text-red-600" role="alert">{msg}</p>}
        <button className="btn-gold w-full justify-center" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
        <p className="text-center text-xs text-slate-500">Esqueceu a senha? Peça ao administrador uma senha temporária.</p>
      </form>
    </AuthShell>
  );
}
