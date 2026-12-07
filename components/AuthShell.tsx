export default function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-full items-center justify-center bg-navy p-6">
      <div className="w-full max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-white.png" alt="asap.commerce" className="mx-auto mb-8 h-10" />
        <div className="rounded-2xl bg-white p-7 shadow-xl">
          <h1 className="mb-1 text-lg font-bold text-navy">{title}</h1>
          <p className="mb-5 text-xs text-slate-500">Visual Workspace · acesso só por convite</p>
          {children}
        </div>
      </div>
    </main>
  );
}
