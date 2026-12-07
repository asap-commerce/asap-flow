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
  async function forgot() {
    if (!email.trim()) return setMsg("Digite seu e-mail acima e clique de novo.");
    await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/definir-senha` });
    setMsg("Se o e-mail tiver acesso, você vai receber um link para criar nova senha.");
  }

  return (
    <AuthShell title="Entrar">
      <form onSubmit={submit} className="space-y-3">
        <input className="input" type="email" placeholder="seu@email.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" type="password" placeholder="Senha" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {msg && <p className="text-xs text-red-600" role="alert">{msg}</p>}
        <button className="btn-gold w-full justify-center" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
        <button type="button" onClick={forgot} className="w-full text-center text-xs text-indigo hover:underline">Esqueci minha senha</button>
      </form>
    </AuthShell>
  );
}
