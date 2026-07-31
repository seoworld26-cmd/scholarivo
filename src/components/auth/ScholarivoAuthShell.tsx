import type { ReactNode } from "react";
import { Info, ShieldCheck, TriangleAlert } from "lucide-react";
import { ScholarivoLogo } from "@/components/ScholarivoLogo";
import { cn } from "@/lib/utils";

export function ScholarivoAuthShell({
  title,
  description,
  children,
  footer,
  eyebrow = "Scholar account access",
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <main className="scholarivo-auth-stage relative flex min-h-[100dvh] items-center justify-center overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6 sm:py-7">
      <div aria-hidden="true" className="scholarivo-auth-dots absolute inset-0" />
      <div aria-hidden="true" className="scholarivo-auth-blob scholarivo-auth-blob-one" />
      <div aria-hidden="true" className="scholarivo-auth-blob scholarivo-auth-blob-two" />
      <div aria-hidden="true" className="scholarivo-auth-blob scholarivo-auth-blob-three" />

      <section className="scholarivo-auth-card relative z-10 w-full max-w-[480px] rounded-[24px] border border-blue-100/90 bg-white p-5 shadow-[0_28px_80px_-34px_rgba(15,55,105,0.35)] sm:p-7">
        <header className="scholarivo-auth-header space-y-5">
          <ScholarivoLogo size="md" showText showByline />
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#2563A8]">{eyebrow}</p>
            <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.025em] text-slate-950 sm:text-[30px]">{title}</h1>
            <p className="max-w-md text-[15px] leading-6 text-slate-600">{description}</p>
          </div>
        </header>

        <div className="scholarivo-auth-body mt-6">{children}</div>
        {footer && <footer className="scholarivo-auth-footer mt-6 border-t border-slate-100 pt-4">{footer}</footer>}
      </section>
    </main>
  );
}

export function ScholarivoAuthNotice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "success" | "error";
}) {
  const Icon = tone === "success" ? ShieldCheck : tone === "error" ? TriangleAlert : Info;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm leading-5",
        tone === "error"
          ? "border-rose-200 bg-rose-50 text-rose-800"
          : tone === "success"
            ? "border-teal-200 bg-teal-50 text-teal-900"
            : "border-blue-200 bg-blue-50/80 text-blue-950",
      )}
    >
      <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
