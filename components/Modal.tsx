"use client";
import { useState } from "react";

export type Ask = { title: string; label?: string; value?: string; options?: { v: string; l: string }[]; confirm?: string; danger?: boolean; text?: string };

/** Pequeno diálogo para texto, escolha ou confirmação. */
export default function Modal({ ask, onClose }: { ask: Ask & { resolve: (v: string | null) => void }; onClose: () => void }) {
  const [v, setV] = useState(ask.value ?? ask.options?.[0]?.v ?? "");
  const done = (val: string | null) => { ask.resolve(val); onClose(); };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 p-4" onMouseDown={() => done(null)}>
      <form className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl" onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); done(v); }}>
        <h2 className="mb-3 font-bold text-navy">{ask.title}</h2>
        {ask.text && <p className="mb-3 text-sm text-slate-600">{ask.text}</p>}
        {ask.options ? (
          <select className="input" value={v} onChange={(e) => setV(e.target.value)}>
            {ask.options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
        ) : ask.label !== undefined ? (
          <input autoFocus className="input" placeholder={ask.label} value={v} onChange={(e) => setV(e.target.value)} maxLength={120} required />
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => done(null)}>Cancelar</button>
          <button className={ask.danger ? "btn bg-red-600 text-white" : "btn-navy"}>{ask.confirm ?? "Salvar"}</button>
        </div>
      </form>
    </div>
  );
}
