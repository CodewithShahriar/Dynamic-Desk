export default function DashboardLoading() {
  return (
    <main aria-label="Loading page" aria-busy="true" className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
      <div className="mb-8 space-y-3">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-zinc-800" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded bg-zinc-900" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="min-h-32 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
            <div className="mb-5 h-3 w-24 animate-pulse rounded bg-zinc-800" />
            <div className="h-8 w-20 animate-pulse rounded bg-zinc-800" />
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {[0, 1].map((index) => (
          <div key={index} className="h-72 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50" />
        ))}
      </div>
    </main>
  );
}
