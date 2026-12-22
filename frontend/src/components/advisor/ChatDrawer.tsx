import { AnimatePresence, motion } from "framer-motion";
import { MessagesSquare, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { ChatDomain } from "../../lib/types";
import { Advisor } from "../../pages/Advisor";

/** Floating chat button that slides the page's domain chat in from the right. */
export function ChatDrawer({ domain, title, subtitle }: { domain: ChatDomain; title: string; subtitle: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  // Portalled: the animated page wrapper uses transforms, which would trap `position: fixed`.
  return createPortal(
    <>
      <AnimatePresence>
        {!open && (
          <motion.button
            type="button"
            aria-label={`Open ${title}`}
            title={title}
            onClick={() => setOpen(true)}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.94 }}
            className="fixed right-6 bottom-6 z-40 flex h-14 w-14 items-center justify-center rounded-full text-ink shadow-[0_0_30px_rgb(212_175_55/0.45)]"
            style={{ background: "linear-gradient(135deg, #F5E6B8, #D4AF37 60%, #A8862A)" }}
          >
            <MessagesSquare className="h-6 w-6" />
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-ink/60 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              aria-hidden
            />
            <motion.aside
              role="dialog"
              aria-label={title}
              className="glass fixed top-0 right-0 z-50 flex h-full w-full flex-col gap-3 rounded-none p-5 sm:w-[460px] sm:rounded-l-3xl"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
            >
              <header className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold tracking-[0.18em] text-champagne uppercase">
                    <MessagesSquare className="h-4 w-4 text-gold" /> {title}
                  </h2>
                  <p className="mt-1 text-xs text-taupe">{subtitle}</p>
                </div>
                <button type="button" aria-label="Close chat" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-taupe hover:text-ivory">
                  <X className="h-5 w-5" />
                </button>
              </header>
              <div className="min-h-0 flex-1">
                <Advisor domain={domain} embedded fill />
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>,
    document.body,
  );
}
