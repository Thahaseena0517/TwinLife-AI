import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSearch,
  FileText,
  FileUp,
  Info,
  Loader2,
  RotateCcw,
  Sparkles,
  Undo2,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChangeTable } from "../advisor/TwinUpdateCard";
import { toast } from "../Toaster";
import { applyDocumentFields, extractDocument, getDocumentSamples, undoLifeEvent } from "../../lib/api";
import { useRefreshTwin } from "../../lib/queries";
import type {
  DetectedDocumentType,
  DocumentExtractResponse,
  DocumentType,
  ExtractedField,
  LifeEvent,
  SampleDocument,
  Twin,
} from "../../lib/types";

const DOC_OPTIONS: { value: DocumentType; label: string }[] = [
  { value: "auto", label: "Auto-detect" },
  { value: "lab_report", label: "Lab report" },
  { value: "insurance_policy", label: "Insurance policy" },
  { value: "salary_slip", label: "Salary slip" },
];

const DOC_LABEL: Record<DetectedDocumentType, string> = {
  lab_report: "Lab report",
  insurance_policy: "Insurance policy",
  salary_slip: "Salary slip",
  unknown: "Document",
};

const CONF_STYLE: Record<ExtractedField["confidence"], string> = {
  high: "border-good/35 bg-good/10 text-good",
  medium: "border-warn/35 bg-warn/10 text-warn",
  low: "border-risk/35 bg-risk/10 text-risk",
};

const DOMAIN_COLOR: Record<Twin, string> = {
  health: "text-health",
  finance: "text-finance",
  insurance: "text-insurance",
};

function formatValue(val: ExtractedField["value"] | null, unit: string) {
  if (val === null || val === undefined) return "Not set";
  if (Array.isArray(val)) return val.length ? val.join(", ") : "None";
  if (unit.startsWith("INR")) return `₹${Math.round(Number(val)).toLocaleString("en-IN")}`;
  if (unit === "%") return `${val}%`;
  return unit ? `${val} ${unit}` : String(val);
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read sample PDF."));
    reader.readAsDataURL(blob);
  });
}

type AppliedState = {
  event: LifeEvent;
  undone: boolean;
  revertedChanges: LifeEvent["changes"];
};

export type ConfirmedDocumentField = {
  domain: Twin;
  field: string;
  label: string;
  value: number | string | string[];
};

type Props = {
  userId: string | null;
  /** "onboard" fills the calibration form; "apply" saves via the LifeEvent pipeline with undo. */
  mode: "onboard" | "apply";
  onApplyToForm?: (result: DocumentExtractResponse, confirmed: ConfirmedDocumentField[]) => void;
};

export function DocumentImportCard({ userId, mode, onApplyToForm }: Props) {
  const queryClient = useQueryClient();
  const refreshTwin = useRefreshTwin(userId);
  const fileInput = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<DocumentType>("auto");
  const [dragging, setDragging] = useState(false);
  const [extracted, setExtracted] = useState<DocumentExtractResponse | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState<string | null>(null);
  const [applied, setApplied] = useState<AppliedState | null>(null);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);

  const samples = useQuery({
    queryKey: ["document-samples"],
    queryFn: getDocumentSamples,
    staleTime: Infinity,
  });

  const loadResult = (res: DocumentExtractResponse) => {
    setExtracted(res);
    setApplied(null);
    setLocalError(null);
    const initSel: Record<string, boolean> = {};
    const initEdits: Record<string, string> = {};
    for (const f of res.fields) {
      const k = `${f.domain}.${f.field}`;
      initSel[k] = true;
      if (!Array.isArray(f.value)) initEdits[k] = String(f.value);
    }
    setSelected(initSel);
    setEdits(initEdits);
  };

  const extract = useMutation({
    mutationFn: extractDocument,
    onSuccess: loadResult,
    onError: (err) => setLocalError(err.message),
  });

  const apply = useMutation({
    mutationFn: (fields: ConfirmedDocumentField[]) =>
      applyDocumentFields({
        user_id: userId!,
        doc_type: extracted!.doc_type,
        summary: extracted!.summary,
        fields,
      }),
    onSuccess: (data) => {
      if (data.snapshot) queryClient.setQueryData(["latest", userId], data.snapshot);
      refreshTwin();
      if (data.event) {
        setApplied({ event: data.event, undone: false, revertedChanges: [] });
        toast("Twin updated from document", {
          tone: "success",
          body: `${data.event.summary} (Event #${data.event.id}). You can undo anytime.`,
        });
      }
    },
    onError: (err) => setLocalError(err.message),
  });

  const undo = useMutation({
    mutationFn: (eventId: number) => undoLifeEvent(userId!, eventId),
    onSuccess: (data) => {
      if (data.snapshot) queryClient.setQueryData(["latest", userId], data.snapshot);
      refreshTwin();
      setApplied((prev) =>
        prev ? { ...prev, undone: true, revertedChanges: data.reverted.changes } : prev,
      );
      toast("Document update reverted", { tone: "info", body: data.reverted.summary });
    },
    onError: (err) => setLocalError(err.message),
  });

  const handleFile = async (file: File) => {
    setLocalError(null);
    const allowed = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      setLocalError("Please upload a PDF, PNG, JPEG or WebP file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setLocalError("File is larger than 10 MB.");
      return;
    }
    const content_base64 = await readAsBase64(file);
    extract.mutate({
      user_id: userId,
      doc_type: docType,
      filename: file.name,
      mime_type: file.type,
      content_base64,
    });
  };

  const testSample = async (sample: SampleDocument) => {
    setLocalError(null);
    setLoadingSample(sample.key);
    try {
      const resp = await fetch(`/api/documents/samples/${encodeURIComponent(sample.key)}`);
      if (!resp.ok) throw new Error("Could not load synthetic sample PDF.");
      const blob = await resp.blob();
      const content_base64 = await blobToBase64(blob);
      extract.mutate({
        user_id: userId,
        doc_type: sample.doc_type,
        filename: sample.filename,
        mime_type: "application/pdf",
        content_base64,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Could not load sample PDF.");
    } finally {
      setLoadingSample(null);
    }
  };

  const confirmedFields = (): ConfirmedDocumentField[] | null => {
    if (!extracted) return null;
    const out: ConfirmedDocumentField[] = [];
    for (const f of extracted.fields) {
      const k = `${f.domain}.${f.field}`;
      if (!selected[k]) continue;
      if (Array.isArray(f.value)) {
        out.push({ domain: f.domain, field: f.field, label: f.label, value: f.value });
      } else {
        const raw = (edits[k] ?? "").trim();
        const num = Number(raw);
        if (raw === "" || !Number.isFinite(num)) {
          setLocalError(`Enter a valid number for ${f.label}, or uncheck it.`);
          return null;
        }
        out.push({ domain: f.domain, field: f.field, label: f.label, value: num });
      }
    }
    if (out.length === 0) {
      setLocalError("Select at least one field to continue.");
      return null;
    }
    return out;
  };

  const handleConfirm = () => {
    setLocalError(null);
    const fields = confirmedFields();
    if (!fields || !extracted) return;
    if (mode === "onboard") {
      onApplyToForm?.(extracted, fields);
    } else {
      apply.mutate(fields);
    }
  };

  const reset = () => {
    setExtracted(null);
    setSelected({});
    setEdits({});
    setLocalError(null);
    setApplied(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  const busy = extract.isPending || Boolean(loadingSample);

  return (
    <div className="flex flex-col gap-5">
      <div className="glass flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ivory">
              <FileSearch className="h-5 w-5 text-gold" /> Upload a document
            </h2>
            <p className="mt-1 text-xs text-taupe">
              Lab report (BP, cholesterol, glucose, HbA1c), health insurance policy PDF, or monthly salary slip.
              You always review every extracted value before anything is saved.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Document type">
            {DOC_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={docType === opt.value}
                onClick={() => setDocType(opt.value)}
                className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                  docType === opt.value
                    ? "border-gold bg-gold/15 text-champagne"
                    : "border-gold/15 text-taupe hover:border-gold/40"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
          onClick={() => !busy && fileInput.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
            dragging
              ? "border-gold bg-gold/10"
              : "border-gold/25 bg-ink/40 hover:border-gold/55 hover:bg-gold/5"
          }`}
        >
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
            }}
          />
          {busy ? (
            <>
              <Loader2 className="h-8 w-8 animate-spin text-gold" />
              <p className="text-sm text-champagne">Reading document with Gemini multimodal…</p>
            </>
          ) : (
            <>
              <FileUp className="h-8 w-8 text-gold" />
              <div>
                <p className="text-sm font-medium text-ivory">Drop a PDF or photo here, or click to browse</p>
                <p className="mt-1 text-xs text-taupe">PDF, PNG, JPEG, WebP · up to 10 MB · sent to Gemini for extraction only</p>
              </div>
            </>
          )}
        </div>

        {samples.data && samples.data.samples.length > 0 && (
          <div className="rounded-xl border border-gold/15 bg-ink/40 p-4">
            <p className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wider text-champagne uppercase">
              <Sparkles className="h-3.5 w-3.5 text-gold" /> Don&apos;t have a document? Try a synthetic sample PDF
            </p>
            <div className="grid gap-3 md:grid-cols-3">
              {samples.data.samples.map((s) => (
                <div key={s.key} className="flex flex-col justify-between gap-3 rounded-xl border border-gold/15 bg-surface/60 p-3">
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-medium text-ivory">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-gold" /> {s.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-taupe">{s.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void testSample(s)}
                      className="btn-gold flex-1 px-3 py-1.5 text-xs disabled:opacity-50"
                    >
                      {loadingSample === s.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Test now"}
                    </button>
                    <a
                      href={`/api/documents/samples/${encodeURIComponent(s.key)}`}
                      download={s.filename}
                      className="btn-ghost px-2.5 py-1.5 text-xs"
                      title={`Download ${s.filename}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {localError && (
          <p role="alert" className="flex items-center gap-2 rounded-xl border border-risk/40 bg-risk/10 px-4 py-2.5 text-sm text-risk">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {localError}
          </p>
        )}
      </div>

      <AnimatePresence>
        {extracted && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass flex flex-col gap-5 p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gold/15 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-semibold text-champagne">Review extracted changes</h3>
                  <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-champagne uppercase">
                    {DOC_LABEL[extracted.doc_type]}
                  </span>
                </div>
                <p className="mt-1 text-xs text-taupe">
                  {extracted.filename} · {extracted.summary}
                </p>
              </div>
              <button type="button" onClick={reset} className="btn-ghost px-3 py-1.5 text-xs">
                <RotateCcw className="h-3.5 w-3.5" /> Upload another
              </button>
            </div>

            {extracted.warnings.length > 0 && (
              <ul className="space-y-1 rounded-xl border border-warn/30 bg-warn/5 p-3 text-xs text-warn">
                {extracted.warnings.map((w, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
                  </li>
                ))}
              </ul>
            )}

            {extracted.fields.length === 0 ? (
              <p className="text-sm text-taupe">
                No matching twin fields were found in this document. Try a clearer file or enter the details in the form.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-sm">
                  <thead>
                    <tr className="text-left text-[10px] tracking-widest text-taupe uppercase">
                      <th className="w-10 pb-2">Use</th>
                      <th className="pb-2 font-medium">Field</th>
                      <th className="pb-2 font-medium">Current → Extracted</th>
                      <th className="pb-2 font-medium">Confidence</th>
                      <th className="pb-2 font-medium">Source note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extracted.fields.map((f) => {
                      const k = `${f.domain}.${f.field}`;
                      const checked = Boolean(selected[k]);
                      return (
                        <tr key={k} className={`border-t border-gold/10 ${checked ? "" : "opacity-50"}`}>
                          <td className="py-3 pr-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              aria-label={`Include ${f.label}`}
                              onChange={(e) => setSelected((s) => ({ ...s, [k]: e.target.checked }))}
                              className="h-4 w-4 cursor-pointer accent-[#d4af37]"
                            />
                          </td>
                          <td className="py-3 pr-3">
                            <span className="block font-medium text-ivory">{f.label}</span>
                            <span className={`text-[10px] uppercase ${DOMAIN_COLOR[f.domain]}`}>{f.domain}</span>
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                              <span className="text-taupe">{formatValue(f.current, f.unit)}</span>
                              <ArrowRight className="h-3 w-3 text-taupe/70" />
                              {Array.isArray(f.value) ? (
                                <span className="text-champagne">{f.value.join(", ")}</span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <input
                                    type="number"
                                    step={f.field === "hba1c" || f.field === "weight_kg" ? 0.1 : 1}
                                    aria-label={`Extracted ${f.label}`}
                                    disabled={!checked || Boolean(applied)}
                                    value={edits[k] ?? String(f.value)}
                                    onChange={(e) => setEdits((prev) => ({ ...prev, [k]: e.target.value }))}
                                    className="w-28 rounded-lg border border-gold/25 bg-ink/70 px-2 py-1 text-right text-champagne outline-none focus:border-gold/70 disabled:opacity-60"
                                  />
                                  {f.unit && <span className="text-[11px] text-taupe">{f.unit === "INR/month" ? "₹/mo" : f.unit === "INR/year" ? "₹/yr" : f.unit === "INR" ? "₹" : f.unit}</span>}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${CONF_STYLE[f.confidence]}`}>
                              {f.confidence}
                            </span>
                          </td>
                          <td className="py-3 text-xs text-taupe">
                            {f.note || f.source_text || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {extracted.missing.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-gold/20 bg-ink/40 p-3 text-xs text-taupe">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <p>
                  <span className="font-medium text-champagne">Not found in document:</span>{" "}
                  {extracted.missing.join(", ")}.{" "}
                  {mode === "onboard"
                    ? "You can add these right in the form on the next step."
                    : "Update these on Calibrate Twin or in the AI Advisor if you have them."}
                </p>
              </div>
            )}

            {extracted.extra_notes.length > 0 && (
              <div className="rounded-xl border border-gold/15 bg-ink/40 p-4">
                <p className="mb-2 text-[10px] font-semibold tracking-widest text-champagne uppercase">
                  Extra details found (not scored directly)
                </p>
                <ul className="space-y-1 text-xs text-taupe">
                  {extracted.extra_notes.map((n, i) => (
                    <li key={i}>• {n}</li>
                  ))}
                </ul>
              </div>
            )}

            {!applied && extracted.fields.length > 0 && (
              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={apply.isPending}
                  onClick={handleConfirm}
                  className="btn-gold px-5 py-2.5 text-sm disabled:opacity-50"
                >
                  {apply.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  {mode === "onboard" ? "Fill form with selected fields" : "Confirm & save to twin (undoable)"}
                </button>
              </div>
            )}

            {applied && (
              <div className="rounded-xl border border-good/35 bg-good/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className={`h-4 w-4 ${applied.undone ? "text-taupe" : "text-good"}`} />
                    <span className={applied.undone ? "text-taupe line-through" : "font-medium text-ivory"}>
                      {applied.undone ? "Reverted" : "Saved"} · Event #{applied.event.id}: {applied.event.summary}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {!applied.undone && (
                      <button
                        type="button"
                        disabled={undo.isPending}
                        onClick={() => undo.mutate(applied.event.id)}
                        className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        {undo.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
                        Undo update
                      </button>
                    )}
                    <Link to="/history" className="btn-ghost px-3 py-1.5 text-xs">
                      View timeline
                    </Link>
                  </div>
                </div>
                {applied.undone
                  ? applied.revertedChanges.length > 0 && <ChangeTable changes={applied.revertedChanges} />
                  : applied.event.changes.length > 0 && <ChangeTable changes={applied.event.changes} />}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
