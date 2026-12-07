"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sb, type Profile } from "./supabase";

/** Garante sessão válida e perfil ativo; senão manda para o login. */
export function useMe() {
  const router = useRouter();
  const [me, setMe] = useState<Profile | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      // links de convite / nova senha chegam na raiz com o token no #hash
      if (/type=(invite|recovery)/.test(location.hash)) { location.replace("/definir-senha" + location.hash); return; }
      const { data: { session } } = await sb().auth.getSession();
      if (!session) return router.replace("/login");
      const { data } = await sb().from("profiles").select("*").eq("id", session.user.id).single();
      if (!data || !data.is_active) {
        await sb().auth.signOut();
        return router.replace("/login?inativo=1");
      }
      if (data.must_change_password) return router.replace("/definir-senha");
      if (alive) setMe(data as Profile);
    })();
    const { data: sub } = sb().auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") router.replace("/login"); });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [router]);
  return me;
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
}
export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return new Date(iso).toLocaleDateString("pt-BR");
}
