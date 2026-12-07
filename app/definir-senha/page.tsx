"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sb } from "@/lib/supabase";
import AuthShell from "@/components/AuthShell";

export default function DefinirSenha() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data } = await sb().auth.getSession();
      if (!data.session) { setMsg("Sessão expirada. Entre de novo pela tela de login."); return; }
      const { data: p } = await sb().from("profiles").select("full_name").eq("id", data.session.user.id).single();
      setName(p?.full_name ?? ""); setReady(true);
    }, 300);
    return () => clearTimeout(t);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (p1.length < 8) return setMsg("A senha precisa ter pelo menos 8 caracteres.");
    if (p1 !== p2) return setMsg("As senhas não são iguais.");
    const { data, error } = await sb().auth.updateUser({ password: p1 });
    if (error) return setMsg("Não foi possível salvar a senha: " + error.message);
    await sb().from("profiles").update({ must_change_password: false, ...(name.trim() ? { full_name: name.trim() } : {}) }).eq("id", data.user.id);
    router.replace("/");
  }

  return (
    <AuthShell title="Criar sua senha">
      {!ready ? <p className="text-sm text-slate-600">{msg ?? "Validando link…"}</p> : (
        <form onSubmit={submit} className="space-y-3">
          <input className="input" placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input" type="password" placeholder="Nova senha (mín. 8)" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} />
          <input className="input" type="password" placeholder="Repita a senha" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} />
          {msg && <p className="text-xs text-red-600" role="alert">{msg}</p>}
          <button className="btn-gold w-full justify-center">Salvar e entrar</button>
        </form>
      )}
    </AuthShell>
  );
}
