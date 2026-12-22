import { motion } from "framer-motion";
import { FileUp, ScanLine } from "lucide-react";
import { Link } from "react-router-dom";
import { DocumentImportCard } from "../components/documents/DocumentImportCard";
import { useCurrentUser } from "../lib/user";

export function Documents() {
  const userId = useCurrentUser();

  if (!userId) {
    return (
      <div className="glass mx-auto mt-10 max-w-xl p-10 text-center">
        <FileUp className="mx-auto h-12 w-12 text-gold" />
        <h2 className="mt-5 font-display text-2xl font-semibold text-metal">Calibrate a twin first</h2>
        <p className="mt-2 text-sm text-taupe">
          You can also upload a document directly during calibration to prefill your twin form.
        </p>
        <Link to="/onboard" className="btn-gold mt-8">
          <ScanLine className="h-4 w-4" /> Calibrate twin
        </Link>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto flex max-w-5xl flex-col gap-5">
      <div className="glass flex flex-wrap items-center gap-4 p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gold/30 bg-gold/10">
          <FileUp className="h-5 w-5 text-gold" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-semibold text-ivory">Document Vault & Importer</h2>
          <p className="text-xs text-taupe">
            Upload a lab report, health policy PDF, or salary slip for <span className="font-mono text-champagne">{userId}</span>.
            Review the diff, edit any value, save as an undoable life event, or test with built-in synthetic sample PDFs.
          </p>
        </div>
      </div>

      <DocumentImportCard userId={userId} mode="apply" />
    </motion.div>
  );
}
