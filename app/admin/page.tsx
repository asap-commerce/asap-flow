"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sb, type Profile } from "@/lib/supabase";
import { useMe } from "@/lib/useMe";
import Header, { Avatar } from "@/components/Header";

function tempPassword() {
  const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint32Array(10));
  return "Asap-" + Array.from(r, (n) => a[n % a.length]).join("");
}

export default function Admin() {
  const me = useMe();
  const router = useRouter();
  const [rows, setRows] = useState<Profile[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [shown, setShown] = useState<{ who: string; email: string; pw: string } | null>(null);
  const load = async () => {
    const { data, error } = await sb().from("profiles").select("*").order("full_name");
    if (error) setErr(error.message); else setRows(data as Profile[]);
  };
  useEffect(() => { if (me && !me.is_admin) router.replace("/"); else if (me) load(); }, [me, router]);

  async function toggle(p: Profile, field: "is_active" | "is_admin") {
    if (p.id === me!.id) return setErr("Você não pode alterar o próprio acesso.");
    const { error } = await sb().from("profiles").update({ [field]: !p[field] }).eq("id", p.id);
    if (error) setErr(error.message); else { setErr(null); load(); }
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const pw = tempPassword();
    const { error } = await sb().rpc("admin_create_member", { p_email: email, p_name: name, p_password: pw });
    if (error) return setErr(error.message);
    setErr(null); setShown({ who: name, email: email.trim().toLowerCase(), pw }); setName(""); setEmail(""); load();
  }
  async function reset(p: Profile) {
    const pw = tempPassword();
    const { error } = await sb().rpc("admin_reset_password", { p_user: p.id, p_password: pw });
    if (error) return setErr(error.message);
    setErr(null); setShown({ who: p.full_name, email: p.email, pw });
  }

  if (!me?.is_admin) return null;
  const msg = shown && `Seu acesso ao Asap Visual Workspace:\n${location.origin}\nE-mail: ${shown.email}\nSenha temporária: ${shown.pw}\n(no primeiro acesso você cria a sua senha)`;
  return (
    <div className="flex h-full flex-col">
      <Header me={me} />
      <main className="mx-auto w-full max-w-3xl overflow-y-auto p-8">
        <h1 className="mb-6 text-xl font-bold text-navy">Usuários</h1>
        <form onSubmit={add} className="mb-6 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4">
          <input className="input min-w-40 flex-1" placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className="input min-w-52 flex-1" type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <button className="btn-gold">+ Adicionar pessoa</button>
        </form>
        {shown && msg && (
          <div className="mb-6 rounded-xl border border-gold bg-gold/10 p-4 text-sm">
            <p className="mb-2 font-semibold text-navy">Acesso de {shown.who} pronto. Envie esta mensagem para a pessoa (a senha só aparece agora):</p>
            <pre className="mb-3 whitespace-pre-wrap rounded-lg bg-white p-3 text-xs">{msg}</pre>
            <div className="flex gap-2">
              <button className="btn-navy" onClick={() => navigator.clipboard.writeText(msg)}>Copiar mensagem</button>
              <button className="btn-ghost" onClick={() => setShown(null)}>Fechar</button>
            </div>
          </div>
        )}
        {err && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {rows.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 p-4">
              <Avatar p={p} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{p.full_name}</div>
                <div className="truncate text-xs text-slate-500">{p.email}</div>
              </div>
              {p.id !== me.id && <button onClick={() => reset(p)} className="rounded-full px-3 py-1 text-xs font-semibold text-indigo hover:bg-indigo/10">Nova senha</button>}
              <button onClick={() => toggle(p, "is_admin")} className={`rounded-full px-3 py-1 text-xs font-semibold ${p.is_admin ? "bg-indigo text-white" : "bg-slate-100 text-slate-500"}`}>Admin</button>
              <button onClick={() => toggle(p, "is_active")} className={`rounded-full px-3 py-1 text-xs font-semibold ${p.is_active ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{p.is_active ? "Ativo" : "Desativado"}</button>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
