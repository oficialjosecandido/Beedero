export default function OrgWorkspaceLoading() {
  return (
    <main className="min-h-screen bg-org-ground text-org-ink" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading organisation workspace…</span>
      <div className="h-14 border-b border-black/30 bg-org-ground" />
      <div className="mx-auto grid max-w-[1500px] lg:grid-cols-[252px_minmax(0,1fr)]">
        <aside className="hidden border-r border-black/15 p-4 lg:block">
          <div className="h-12 bg-black/10" />
          <div className="mt-6 space-y-2">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="h-9 bg-black/10" />
            ))}
          </div>
        </aside>
        <section className="min-w-0 p-4 sm:p-6 lg:p-8">
          <div className="h-52 bg-beedero-black" />
          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
            <div className="h-64 border-2 border-beedero-border bg-beedero-black" />
            <div className="h-64 border-2 border-beedero-border bg-org-chip" />
          </div>
        </section>
      </div>
    </main>
  );
}
