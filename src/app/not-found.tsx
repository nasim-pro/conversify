import Link from "next/link";
import { Compass } from "lucide-react";

/** Friendly 404 page with a route back to the chat workspace. */
export default function NotFound() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-slate-950 px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300">
        <Compass className="h-8 w-8" />
      </div>
      <div>
        <h1 className="text-xl font-semibold text-white">Page not found</h1>
        <p className="mt-1 max-w-sm text-sm text-slate-400">
          The page you are looking for does not exist or has moved.
        </p>
      </div>
      <Link
        href="/"
        className="rounded-full bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
      >
        Back to Conversify
      </Link>
    </main>
  );
}
