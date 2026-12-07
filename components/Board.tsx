"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Excalidraw, MainMenu, reconcileElements, convertToExcalidrawElements, CaptureUpdateAction, FONT_FAMILY,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, Collaborator, SocketId } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import "@excalidraw/excalidraw/index.css";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { sb, type Profile } from "@/lib/supabase";
import { Avatar } from "@/components/Header";

type El = OrderedExcalidrawElement;
type Peer = { id: string; full_name: string; color: string };
const STICKY_COLORS = ["#FFE08A", "#FFC9C9", "#B2F2BB", "#A5D8FF", "#D0BFFF"];

export default function Board({ id, me }: { id: string; me: Profile }) {
  const api = useRef<ExcalidrawImperativeAPI | null>(null);
  const chan = useRef<RealtimeChannel | null>(null);
  const known = useRef(new Map<string, number>()); // versão já sincronizada por elemento
  const pendingSave = useRef(new Map<string, El>());
  const pendingCast = useRef(new Map<string, El>());
  const collabs = useRef(new Map<SocketId, Collaborator>());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const castTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPtr = useRef(0);
  const [title, setTitle] = useState("");
  const [initial, setInitial] = useState<El[] | null>(null);
  const [status, setStatus] = useState<"salvo" | "salvando" | "erro">("salvo");
  const [peers, setPeers] = useState<Peer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [stickyColor, setStickyColor] = useState(STICKY_COLORS[0]);

  // 1. Carrega o quadro do banco
  useEffect(() => {
    (async () => {
      const [b, els] = await Promise.all([
        sb().from("boards").select("title,deleted_at").eq("id", id).single(),
        sb().from("board_elements").select("data,version").eq("board_id", id).eq("is_deleted", false),
      ]);
      if (b.error || !b.data || b.data.deleted_at) return setError("Quadro não encontrado ou está na lixeira.");
      if (els.error) return setError("Erro ao carregar: " + els.error.message);
      setTitle(b.data.title);
      const list = (els.data ?? []).map((r) => r.data as El);
      list.forEach((e) => known.current.set(e.id, e.version));
      setInitial(list);
    })();
  }, [id]);

  // 2. Salvamento: grava no banco os elementos alterados (agrupa em 800 ms)
  const flushSave = useCallback(async () => {
    if (!pendingSave.current.size) return;
    const batch = [...pendingSave.current.values()];
    pendingSave.current.clear();
    setStatus("salvando");
    const { error } = await sb().rpc("upsert_elements", { p_board: id, p_elements: batch });
    if (error) {
      batch.forEach((e) => { if (!pendingSave.current.has(e.id)) pendingSave.current.set(e.id, e); });
      setStatus("erro");
      saveTimer.current = setTimeout(flushSave, 3000); // tenta de novo
    } else setStatus(pendingSave.current.size ? "salvando" : "salvo");
  }, [id]);

  const flushCast = useCallback(() => {
    if (!pendingCast.current.size || !chan.current) return;
    const els = [...pendingCast.current.values()];
    pendingCast.current.clear();
    chan.current.send({ type: "broadcast", event: "els", payload: { els } });
  }, []);

  // 3. Tempo real: canal privado do quadro (edições, cursores, presença)
  useEffect(() => {
    if (!initial) return;
    let ch: RealtimeChannel;
    (async () => {
      const { data } = await sb().auth.getSession();
      sb().realtime.setAuth(data.session?.access_token ?? null);
      ch = sb().channel(`board:${id}`, { config: { private: true, broadcast: { self: false }, presence: { key: me.id } } });
      ch.on("broadcast", { event: "els" }, ({ payload }) => {
        const a = api.current; if (!a) return;
        const remote = payload.els as RemoteExcalidrawElement[];
        const merged = reconcileElements(a.getSceneElementsIncludingDeleted() as El[], remote, a.getAppState());
        const byId = new Map(merged.map((e) => [e.id, e]));
        remote.forEach((r) => { const m = byId.get(r.id); if (m && m.version === r.version) known.current.set(r.id, r.version); });
        a.updateScene({ elements: merged, captureUpdate: CaptureUpdateAction.NEVER });
      });
      ch.on("broadcast", { event: "ptr" }, ({ payload }) => {
        const a = api.current; if (!a) return;
        const p = payload as { uid: string; name: string; color: string; x: number; y: number; button: "up" | "down" };
        collabs.current.set(p.uid as SocketId, {
          id: p.uid, username: p.name, pointer: { x: p.x, y: p.y, tool: "pointer" }, button: p.button,
          color: { background: p.color, stroke: p.color },
        });
        a.updateScene({ collaborators: new Map(collabs.current) });
      });
      ch.on("presence", { event: "sync" }, () => {
        const st = ch.presenceState<Peer>();
        const list = Object.values(st).map((v) => v[0]).filter(Boolean) as Peer[];
        setPeers(list);
        let changed = false;
        for (const k of [...collabs.current.keys()]) if (!st[k]) { collabs.current.delete(k); changed = true; }
        if (changed) api.current?.updateScene({ collaborators: new Map(collabs.current) });
      });
      ch.subscribe(async (s) => {
        if (s === "SUBSCRIBED") {
          chan.current = ch;
          await ch.track({ id: me.id, full_name: me.full_name, color: me.color });
          // após conectar, puxa do banco o que mudou enquanto carregava
          const { data: fresh } = await sb().from("board_elements").select("data").eq("board_id", id);
          const a = api.current;
          if (fresh && a) {
            const remote = fresh.map((r) => r.data) as RemoteExcalidrawElement[];
            a.updateScene({ elements: reconcileElements(a.getSceneElementsIncludingDeleted() as El[], remote, a.getAppState()), captureUpdate: CaptureUpdateAction.NEVER });
            remote.forEach((r) => { if ((known.current.get(r.id) ?? -1) < r.version) known.current.set(r.id, r.version); });
          }
        }
      });
    })();
    const beforeUnload = (e: BeforeUnloadEvent) => { if (pendingSave.current.size) { flushSave(); e.preventDefault(); } };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      flushSave();
      chan.current = null;
      if (ch) sb().removeChannel(ch);
    };
  }, [initial, id, me, flushSave]);

  // 4. A cada mudança local, separa só o que mudou de versão
  const onChange = useCallback(() => {
    const a = api.current; if (!a) return;
    let dirty = false;
    for (const e of a.getSceneElementsIncludingDeleted() as El[]) {
      if ((known.current.get(e.id) ?? -1) >= e.version) continue;
      known.current.set(e.id, e.version);
      pendingSave.current.set(e.id, e); pendingCast.current.set(e.id, e); dirty = true;
    }
    if (!dirty) return;
    setStatus("salvando");
    if (!castTimer.current) castTimer.current = setTimeout(() => { castTimer.current = null; flushCast(); }, 80);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flushSave, 800);
  }, [flushCast, flushSave]);

  const onPointerUpdate = useCallback((p: { pointer: { x: number; y: number }; button: "up" | "down" }) => {
    const now = Date.now();
    if (now - lastPtr.current < 250 || !chan.current) return; // no máx. 4 por segundo
    lastPtr.current = now;
    chan.current.send({ type: "broadcast", event: "ptr", payload: { uid: me.id, name: me.full_name, color: me.color, x: p.pointer.x, y: p.pointer.y, button: p.button } });
  }, [me]);

  function addSticky() {
    const a = api.current; if (!a) return;
    const st = a.getAppState();
    const x = -st.scrollX + st.width / 2 / st.zoom.value - 100;
    const y = -st.scrollY + st.height / 2 / st.zoom.value - 100;
    const els = convertToExcalidrawElements([{
      type: "rectangle", x, y, width: 200, height: 200, backgroundColor: stickyColor, fillStyle: "solid",
      strokeColor: "transparent", roughness: 0, roundness: { type: 3 },
      label: { text: "Escreva aqui", fontSize: 20, fontFamily: FONT_FAMILY.Nunito, strokeColor: "#1A1A1A" },
    }]);
    a.updateScene({ elements: [...a.getSceneElementsIncludingDeleted(), ...els], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    a.setActiveTool({ type: "selection" });
  }

  async function saveTitle(t: string) {
    const v = t.trim() || "Quadro sem título";
    setTitle(v);
    await sb().from("boards").update({ title: v }).eq("id", id);
  }

  if (error) return <div className="p-10 text-sm text-red-600">{error} <Link className="text-indigo underline" href="/">Voltar</Link></div>;
  if (!initial) return <div className="p-10 text-sm text-slate-500">Abrindo quadro…</div>;

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 bg-navy px-4 text-white">
        <Link href="/" className="rounded px-2 py-1 text-sm text-white/70 hover:text-gold" title="Voltar ao início">←</Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/symbol.png" alt="" className="h-5" />
        <input defaultValue={title} onBlur={(e) => e.target.value !== title && saveTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="min-w-0 max-w-sm flex-1 rounded bg-transparent px-2 py-1 text-sm font-semibold outline-none hover:bg-white/10 focus:bg-white/10" />
        <span data-testid="save-status" className={`text-xs ${status === "erro" ? "text-red-300" : "text-white/60"}`}>
          {status === "salvo" ? "✓ Salvo" : status === "salvando" ? "Salvando…" : "Sem conexão, tentando de novo…"}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-white/10 p-1">
            {STICKY_COLORS.map((c) => (
              <button key={c} onClick={() => setStickyColor(c)} title="Cor do post-it"
                className={`mx-0.5 h-4 w-4 rounded-sm ${stickyColor === c ? "ring-2 ring-gold" : ""}`} style={{ background: c }} />
            ))}
            <button onClick={addSticky} className="ml-1 rounded-md bg-gold px-2.5 py-1 text-xs font-bold text-navy">+ Post-it</button>
          </div>
          <div className="flex -space-x-2" data-testid="peers">
            {peers.map((p) => <Avatar key={p.id} p={p} size={28} />)}
          </div>
        </div>
      </header>
      <div className="min-h-0 flex-1">
        <Excalidraw
          excalidrawAPI={(a) => { api.current = a; }}
          initialData={{ elements: initial, appState: { currentItemRoughness: 0, currentItemFontFamily: FONT_FAMILY.Nunito, viewBackgroundColor: "#ffffff" }, scrollToContent: true }}
          onChange={onChange}
          onPointerUpdate={onPointerUpdate}
          isCollaborating
          langCode="pt-BR"
          UIOptions={{ tools: { image: false }, canvasActions: { loadScene: false, saveToActiveFile: false, clearCanvas: false, toggleTheme: false } }}
        >
          <MainMenu>
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
          </MainMenu>
        </Excalidraw>
      </div>
    </div>
  );
}
