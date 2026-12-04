"use client";

import type { ReactNode } from "react";
import { MessagesSquare, ShieldCheck, Sparkles } from "lucide-react";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

/** Shared split-screen shell used by the login and registration pages. */
const AuthLayout = ({ title, subtitle, children, footer }: AuthLayoutProps) => {
  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden px-4 py-8 sm:px-6 lg:px-8">
      <div
        className="absolute inset-0 bg-[url('/pic2.jpg')] bg-cover bg-center"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-br from-slate-950/95 via-slate-950/85 to-indigo-950/80"
        aria-hidden="true"
      />

      <div className="relative z-10 grid w-full max-w-5xl items-center gap-10 lg:grid-cols-2">
        <section className="hidden lg:block">
          <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 backdrop-blur">
            <Sparkles className="h-4 w-4 text-indigo-300" />
            Chat, call, and stay close
          </div>
          <h1 className="mt-6 text-5xl font-bold tracking-tight text-white">
            Conversify
          </h1>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-slate-300">
            A clean, real-time messaging workspace with audio and video calls,
            online presence, and conversation history.
          </p>
          <ul className="mt-8 space-y-4 text-slate-300">
            <li className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                <MessagesSquare className="h-5 w-5" />
              </span>
              Instant messages with live typing indicators
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <ShieldCheck className="h-5 w-5" />
              </span>
              Private, token-protected conversations
            </li>
          </ul>
        </section>

        <section className="mx-auto w-full max-w-md">
          <div className="mb-6 text-center lg:hidden">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-900/40">
              <MessagesSquare className="h-7 w-7" />
            </div>
            <h1 className="mt-3 text-2xl font-bold text-white">Conversify</h1>
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-2xl shadow-slate-950/50 backdrop-blur-xl sm:p-8">
            <h2 className="text-2xl font-semibold text-white">{title}</h2>
            <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>

          {footer && (
            <div className="mt-5 text-center text-sm text-slate-300">
              {footer}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default AuthLayout;
