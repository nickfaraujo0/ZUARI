import { cn } from "@/lib/utils";

/** Grey placeholder block; pulses unless the user prefers reduced motion. */
export const Bone = ({ className }: { className?: string }) => <div className={cn("rounded-lg bg-stone-200/70 motion-safe:animate-pulse", className)} />;

const CardBone = ({ className, rows = 3 }: { className?: string; rows?: number }) => (
  <div className={cn("rounded-xl border border-line bg-white p-5 shadow-card", className)}>
    <Bone className="h-4 w-1/3" />
    <div className="mt-5 space-y-3">{Array.from({ length: rows }, (_, i) => <Bone key={i} className={cn("h-3.5", i % 3 === 2 ? "w-2/3" : "w-full")} />)}</div>
  </div>
);

const Loading = ({ children }: { children: React.ReactNode }) => <div aria-busy="true">{children}<span className="sr-only">Loading…</span></div>;

const Header = () => (
  <div className="mb-6 space-y-2"><Bone className="h-9 w-56" /><Bone className="h-3.5 w-72 max-w-full" /></div>
);

/** Generic desktop page: title, a row of stat tiles, then a wide card beside a narrow one. */
export function PageSkeleton() {
  return (
    <Loading>
      <Header />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <CardBone key={i} rows={1} />)}</div>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]"><CardBone rows={7} /><CardBone rows={4} /></div>
    </Loading>
  );
}

/** Dashboard: stat tiles, the "waiting on you" list, then the project grid. */
export function DashboardSkeleton() {
  return (
    <Loading>
      <Header />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <CardBone key={i} rows={2} />)}</div>
      <CardBone className="mt-6" rows={4} />
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <CardBone key={i} rows={3} />)}</div>
    </Loading>
  );
}

/** ZUARI Site: stacked task-card shapes, sized for a phone. */
export function SiteSkeleton() {
  return (
    <Loading>
      <div className="px-5 pt-6"><Bone className="h-8 w-44" /><Bone className="mt-2 h-3.5 w-64 max-w-full" /></div>
      <div className="space-y-3 p-5">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-2xl border border-line bg-white p-4 shadow-card">
            <div className="flex items-start justify-between gap-3"><Bone className="h-5 w-3/5" /><Bone className="h-6 w-20 rounded-full" /></div>
            <Bone className="mt-4 h-2 w-full rounded-full" /><Bone className="mt-3 h-3.5 w-1/3" />
          </div>
        ))}
      </div>
    </Loading>
  );
}
