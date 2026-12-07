"use client";
import Link from "next/link";
import { sb, type Profile } from "@/lib/supabase";
import { initials } from "@/lib/useMe";

export function Avatar({ p, size = 30 }: { p: Pick<Profile, "full_name" | "color">; size?: number }) {
  return (
    <span title={p.full_name} className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white"
      style={{ background: p.color, width: size, height: size, fontSize: size * 0.38 }}>{initials(p.full_name)}</span>
  );
}

export default function Header({ me }: { me: Profile }) {
  return (
    <header className="flex h-14 items-center gap-4 bg-navy px-5 text-white">
      <Link href="/" className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-white.png" alt="asap.commerce" className="h-6" />
        <span className="border-l border-white/20 pl-3 text-sm font-semibold text-white/80">Visual Workspace</span>
      </Link>
      <div className="ml-auto flex items-center gap-3">
        {me.is_admin && <Link href="/admin" className="text-xs font-semibold text-white/70 hover:text-gold">Usuários</Link>}
        <Avatar p={me} />
        <button onClick={() => sb().auth.signOut()} className="text-xs text-white/70 hover:text-gold">Sair</button>
      </div>
    </header>
  );
}
