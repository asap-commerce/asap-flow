"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sb, type Profile } from "@/lib/supabase";
import { useMe } from "@/lib/useMe";
import Header, { Avatar } from "@/components/Header";

const INVITE_URL = "https://supabase.com/dashboard/project/acongtzwxdeybfmfbxzq/auth/users";

export default function Admin() {
  const me = useMe();
  const router = useRouter();
  const [rows, setRows] = useState<Profile[]>([]);
  const [err, setErr] = useState<string | null>(null);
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

  if (!me?.is_admin) return null;
  return (
    <div className="flex h-full flex-col">
      <Header me={me} />
      <main className="mx-auto w-full max-w-3xl p-8">
        <div className="mb-6 flex items-center gap-3">
          <h1 className="mr-auto text-xl font-bold text-navy">Usuários</h1>
          <a className="btn-gold" href={INVITE_URL} target="_blank" rel="noreferrer">+ Convidar no Supabase</a>
        </div>
        <p className="mb-4 text-xs text-slate-500">
          Para convidar: no Supabase, clique em <b>Add user → Send invitation</b> e digite o e-mail. A pessoa recebe o link, cria a senha e já entra.
          Desativar corta o acesso na hora, sem apagar nada do que a pessoa fez.
        </p>
        {err && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {rows.map((p) => (
            <div key={p.id} className="flex items-center gap-3 p-4">
              <Avatar p={p} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{p.full_name}</div>
                <div className="truncate text-xs text-slate-500">{p.email}</div>
              </div>
              <button onClick={() => toggle(p, "is_admin")} className={`rounded-full px-3 py-1 text-xs font-semibold ${p.is_admin ? "bg-indigo text-white" : "bg-slate-100 text-slate-500"}`}>Admin</button>
              <button onClick={() => toggle(p, "is_active")} className={`rounded-full px-3 py-1 text-xs font-semibold ${p.is_active ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{p.is_active ? "Ativo" : "Desativado"}</button>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
