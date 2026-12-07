"use client";
import dynamic from "next/dynamic";
import { use } from "react";
import { useMe } from "@/lib/useMe";

const Board = dynamic(() => import("@/components/Board"), { ssr: false, loading: () => <div className="p-10 text-sm text-slate-500">Abrindo quadro…</div> });

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const me = useMe();
  if (!me) return <div className="p-10 text-sm text-slate-500">Carregando…</div>;
  return <Board id={id} me={me} />;
}
