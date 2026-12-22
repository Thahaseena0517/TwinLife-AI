import { AnimatePresence, motion } from "framer-motion";
import { Maximize2, X, type LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Props = {
  title: string;
  icon?: LucideIcon;
  accent?: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** Body height cap in px before the rest moves into a pop-up; `false` never clips (charts, forms). */
  maxBody?: number | false;
  children: ReactNode;
};

export const panelVariants = {
  hidden: { opacity: 0, y: 24, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } },
};

function Heading({ title, icon: Icon, accent, subtitle }: Pick<Props, "title" | "icon" | "accent" | "subtitle">) {
  return (
    <div className="min-w-0">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold tracking-[0.18em] text-champagne uppercase">
        {Icon && <Icon className={`h-4 w-4 shrink-0 ${accent}`} />}
        <span className="truncate">{title}</span>
      </h2>
      {subtitle && <p className="mt-1 text-xs text-taupe">{subtitle}</p>}
    </div>
  );
}

/** Standard card: fills its grid cell, clips long content and offers the full view in a pop-up. */
export function Panel({ title, icon, accent = "text-gold", subtitle, action, className = "", maxBody = 420, children }: Props) {
  const body = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const el = body.current;
    if (!el || maxBody === false) return;
    const check = () => setOverflows(el.scrollHeight > maxBody + 8);
    check();
    const observer = new ResizeObserver(check);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [maxBody, children]);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  return (
    <motion.section
      variants={panelVariants}
      className={`glass relative flex h-full min-w-0 flex-col overflow-hidden p-6 ${className}`}
    >
      <header className="relative mb-5 flex items-start justify-between gap-3 border-b border-gold/15 pb-3">
        <Heading title={title} icon={icon} accent={accent} subtitle={subtitle} />
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {overflows && (
            <button type="button" onClick={() => setOpen(true)} aria-label={`Open ${title} in full`} title="Show all"
              className="rounded-lg border border-gold/20 p-1.5 text-taupe transition-colors hover:border-gold/60 hover:text-champagne">
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>
      <div className="relative flex-1">
        <div ref={body} className="overflow-hidden" style={maxBody === false ? undefined : { maxHeight: maxBody }}>
          {children}
        </div>
        {overflows && (
          <div className="absolute inset-x-0 bottom-0 flex h-20 items-end justify-center bg-gradient-to-t from-[#14120e] via-[#14120e]/90 to-transparent">
            <button type="button" onClick={() => setOpen(true)} className="btn-ghost px-4 py-1.5 text-xs">
              <Maximize2 className="h-3.5 w-3.5" /> Show all
            </button>
          </div>
        )}
      </div>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
              <motion.div role="dialog" aria-modal aria-label={title} onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16 }}
                className="glass flex max-h-[88vh] w-full max-w-4xl flex-col p-6">
                <header className="mb-5 flex items-start justify-between gap-3 border-b border-gold/15 pb-3">
                  <Heading title={title} icon={icon} accent={accent} subtitle={subtitle} />
                  <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-1.5 text-taupe hover:text-ivory">
                    <X className="h-5 w-5" />
                  </button>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto pr-1">{children}</div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </motion.section>
  );
}
