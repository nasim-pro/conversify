import { Loader2 } from "lucide-react";

/** Full-screen loading state shown while a route segment is prepared. */
export default function Loading() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center gap-3 bg-slate-950 text-slate-300">
      <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
      <span className="text-sm">Loading Conversify…</span>
    </main>
  );
}
