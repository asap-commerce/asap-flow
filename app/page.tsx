"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { sb, type Board, type Folder, type Profile } from "@/lib/supabase";
import { useMe, timeAgo } from "@/lib/useMe";
import Header, { Avatar } from "@/components/Header";
import Modal, { type Ask } from "@/components/Modal";

type View = { kind: "all" } | { kind: "fav" } | { kind: "trash" } | { kind: "folder"; id: string };

export default function Dashboard() {
  const me = useMe();
  const router = useRouter();
  const [boards, setBoards] = useState<Board[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [people, setPeople] = useState<Record<string, Profile>>({});
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [view, setView] = useState<View>({ kind: "all" });
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [ask, setAsk] = useState<(Ask & { resolve: (v: string | null) => void }) | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const prompt = (a: Ask) => new Promise<string | null>((resolve) => setAsk({ ...a, resolve }));

  const load = useCallback(async () => {
    const [b, f, p, fv] = await Promise.all([
      sb().from("boards").select("*").order("updated_at", { ascending: false }),
      sb().from("folders").select("id,name").order("name"),
      sb().from("profiles").select("*"),
      sb().from("board_favorites").select("board_id"),
    ]);
    const e = b.error || f.error || p.error || fv.error;
    if (e) return setErr("Não foi possível carregar: " + e.message);
    setBoards(b.data as Board[]); setFolders(f.data as Folder[]);
    setPeople(Object.fromEntries((p.data as Profile[]).map((x) => [x.id, x])));
    setFavs(new Set((fv.data ?? []).map((x) => x.board_id as string)));
  }, []);
  useEffect(() => { if (me) load(); }, [me, load]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return boards.filter((b) => {
      if (view.kind === "trash" ? !b.deleted_at : b.deleted_at) return false;
      if (view.kind === "fav" && !favs.has(b.id)) return false;
      if (view.kind === "folder" && b.folder_id !== view.id) return false;
      return !term || b.title.toLowerCase().includes(term);
    });
  }, [boards, view, q, favs]);

  async function run(p: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await p;
    if (error) setErr(error.message); else { setErr(null); await load(); }
  }
  async function newBoard() {
    const title = await prompt({ title: "Novo quadro", label: "Nome do quadro", confirm: "Criar" });
    if (!title) return;
    const { data, error } = await sb().from("boards")
      .insert({ title: title.trim(), folder_id: view.kind === "folder" ? view.id : null }).select("id").single();
    if (error) return setErr(error.message);
    router.push(`/quadro/${data.id}`);
  }
  async function newFolder() {
    const name = await prompt({ title: "Nova pasta", label: "Nome da pasta", confirm: "Criar" });
    if (name) run(sb().from("folders").insert({ name: name.trim() }));
  }
  async function folderAction(f: Folder, act: "rename" | "delete") {
    if (act === "rename") {
      const name = await prompt({ title: "Renomear pasta", label: "Nome", value: f.name });
      if (name) run(sb().from("folders").update({ name: name.trim() }).eq("id", f.id));
    } else if (await prompt({ title: `Excluir a pasta "${f.name}"?`, text: "Os quadros dela não são apagados, só ficam sem pasta.", confirm: "Excluir", danger: true }) !== null) {
      await run(sb().from("folders").delete().eq("id", f.id)); setView({ kind: "all" });
    }
  }
  async function boardAction(b: Board, act: string) {
    setMenu(null);
    const t = sb().from("boards");
    if (act === "rename") {
      const title = await prompt({ title: "Renomear quadro", label: "Nome", value: b.title });
      if (title) run(t.update({ title: title.trim() }).eq("id", b.id));
    } else if (act === "move") {
      const v = await prompt({ title: "Mover para pasta", options: [{ v: "", l: "Sem pasta" }, ...folders.map((f) => ({ v: f.id, l: f.name }))], value: b.folder_id ?? "", confirm: "Mover" });
      if (v !== null) run(t.update({ folder_id: v || null }).eq("id", b.id));
    } else if (act === "trash") run(t.update({ deleted_at: new Date().toISOString() }).eq("id", b.id));
    else if (act === "restore") run(t.update({ deleted_at: null }).eq("id", b.id));
    else if (act === "destroy") {
      if (await prompt({ title: `Excluir "${b.title}" para sempre?`, text: "Essa ação não pode ser desfeita.", confirm: "Excluir", danger: true }) !== null)
        run(t.delete().eq("id", b.id));
    }
  }
  async function toggleFav(b: Board) {
    if (favs.has(b.id)) run(sb().from("board_favorites").delete().eq("board_id", b.id).eq("user_id", me!.id));
    else run(sb().from("board_favorites").insert({ board_id: b.id }));
  }

  if (!me) return <div className="p-10 text-sm text-slate-500">Carregando…</div>;
  const navItem = (v: View, label: string, count?: number) => {
    const active = JSON.stringify(v) === JSON.stringify(view);
    return (
      <button onClick={() => setView(v)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${active ? "bg-indigo text-white" : "text-slate-700 hover:bg-slate-200/60"}`}>
        <span className="truncate">{label}</span>{count !== undefined && <span className="text-xs opacity-60">{count}</span>}
      </button>
    );
  };
  const live = boards.filter((b) => !b.deleted_at);
  const heading = view.kind === "all" ? "Todos os quadros" : view.kind === "fav" ? "Favoritos" : view.kind === "trash" ? "Lixeira" : folders.find((f) => f.id === view.id)?.name ?? "Pasta";

  return (
    <div className="flex h-full flex-col" onClick={() => setMenu(null)}>
      <Header me={me} />
      <div className="flex min-h-0 flex-1">
        <aside className="w-60 shrink-0 space-y-1 overflow-y-auto border-r border-slate-200 bg-white p-3">
          {navItem({ kind: "all" }, "Todos os quadros", live.length)}
          {navItem({ kind: "fav" }, "Favoritos", live.filter((b) => favs.has(b.id)).length)}
          <div className="flex items-center justify-between px-3 pt-4 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Pastas <button onClick={newFolder} className="text-base leading-none text-indigo" title="Nova pasta">+</button>
          </div>
          {folders.map((f) => (
            <div key={f.id} className="group relative">
              {navItem({ kind: "folder", id: f.id }, f.name, live.filter((b) => b.folder_id === f.id).length)}
              <span className="absolute top-1.5 right-8 hidden gap-1 group-hover:flex">
                <button title="Renomear" onClick={() => folderAction(f, "rename")} className="rounded px-1 text-xs text-slate-500 hover:bg-white">✎</button>
                <button title="Excluir" onClick={() => folderAction(f, "delete")} className="rounded px-1 text-xs text-slate-500 hover:bg-white">✕</button>
              </span>
            </div>
          ))}
          <div className="pt-4">{navItem({ kind: "trash" }, "Lixeira", boards.length - live.length)}</div>
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto p-8">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h1 className="mr-auto text-xl font-bold text-navy">{heading}</h1>
            <input className="input max-w-xs" placeholder="Buscar quadro…" value={q} onChange={(e) => setQ(e.target.value)} />
            {view.kind !== "trash" && <button className="btn-gold" onClick={newBoard}>+ Novo quadro</button>}
          </div>
          {err && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}
          {view.kind === "trash" && <p className="mb-4 text-xs text-slate-500">Quadros na lixeira são apagados de vez depois de 30 dias.</p>}
          {list.length === 0 ? <p className="py-20 text-center text-sm text-slate-400">Nenhum quadro aqui ainda.</p> : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
              {list.map((b) => {
                const who = b.updated_by ? people[b.updated_by] : undefined;
                const folder = folders.find((f) => f.id === b.folder_id);
                return (
                  <div key={b.id} className="group relative rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
                    <button onClick={() => !b.deleted_at && router.push(`/quadro/${b.id}`)} className="block w-full text-left">
                      <div className="flex h-28 items-center justify-center rounded-t-xl bg-[radial-gradient(#d5d8e3_1px,transparent_1px)] [background-size:14px_14px]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/symbol.png" alt="" className="h-8 opacity-30" />
                      </div>
                      <div className="p-4">
                        <div className="truncate pr-6 font-semibold text-navy">{b.title}</div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                          {who && <Avatar p={who} size={18} />}
                          <span className="truncate">{who ? who.full_name.split(" ")[0] + " · " : ""}{timeAgo(b.updated_at)}{folder ? ` · ${folder.name}` : ""}</span>
                        </div>
                      </div>
                    </button>
                    {!b.deleted_at && (
                      <button onClick={() => toggleFav(b)} title="Favoritar" className={`absolute top-2 left-2 rounded-md bg-white/90 px-1.5 text-lg leading-tight ${favs.has(b.id) ? "text-gold" : "text-slate-300 opacity-0 group-hover:opacity-100"}`}>★</button>
                    )}
                    <button onClick={(e) => { e.stopPropagation(); setMenu(menu === b.id ? null : b.id); }} className="absolute right-2 bottom-4 rounded px-2 text-slate-400 hover:bg-slate-100" title="Opções">⋯</button>
                    {menu === b.id && (
                      <div className="absolute right-2 bottom-12 z-10 w-44 rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg" onClick={(e) => e.stopPropagation()}>
                        {(b.deleted_at ? [["restore", "Restaurar"], ["destroy", "Excluir para sempre"]] : [["rename", "Renomear"], ["move", "Mover para pasta"], ["trash", "Mover para lixeira"]]).map(([a, l]) => (
                          <button key={a} onClick={() => boardAction(b, a)} className={`block w-full px-3 py-1.5 text-left hover:bg-slate-100 ${a === "destroy" || a === "trash" ? "text-red-600" : ""}`}>{l}</button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
      {ask && <Modal ask={ask} onClose={() => setAsk(null)} />}
    </div>
  );
}
