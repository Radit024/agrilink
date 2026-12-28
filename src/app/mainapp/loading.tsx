export default function MainAppLoading() {
  return (
    <div className="space-y-5 pb-12 animate-pulse" aria-busy="true" aria-label="Memuat konten...">
      {/* Skeleton Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-10 w-44 rounded-full bg-surface-muted" />
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-36 rounded-full bg-surface-muted" />
          <div className="h-10 w-40 rounded-full bg-border" />
        </div>
      </div>

      {/* Skeleton 4 KPI Cards (FigCraft Geometry: rounded-[20px] h-32) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-32 rounded-[20px] border border-border bg-card p-5 flex flex-col justify-between"
          >
            <div className="h-3.5 w-28 rounded bg-surface-muted" />
            <div className="h-7 w-20 rounded-md bg-border" />
            <div className="h-3 w-36 rounded bg-surface-muted" />
          </div>
        ))}
      </div>

      {/* Skeleton Evidence Row (8 / 4 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="h-[292px] rounded-[20px] border border-border bg-card p-5 lg:col-span-8">
          <div className="h-4 w-44 rounded bg-border" />
          <div className="mt-5 h-[200px] rounded-[12px] bg-surface-muted" />
        </div>
        <div className="h-[292px] rounded-[20px] border border-border bg-card p-5 lg:col-span-4 flex flex-col justify-between">
          <div className="h-4 w-32 rounded bg-border" />
          <div className="mx-auto size-40 rounded-full bg-surface-muted" />
          <div className="h-3 w-24 rounded bg-surface-muted" />
        </div>
      </div>

      {/* Skeleton Bottom Table + Progress Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-[20px] border border-border bg-card p-5 lg:col-span-8 space-y-3">
          <div className="h-4 w-36 rounded bg-border" />
          <div className="h-9 w-full rounded-[8px] bg-surface-muted" />
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-10 w-full rounded bg-surface-muted/70" />
          ))}
        </div>
        <div className="rounded-[20px] border border-border bg-card p-5 lg:col-span-4 space-y-5">
          <div className="h-4 w-40 rounded bg-border" />
          {[1, 2, 3].map((bar) => (
            <div key={bar} className="space-y-2">
              <div className="h-3 w-32 rounded bg-surface-muted" />
              <div className="h-5 w-full rounded-full bg-surface-muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
