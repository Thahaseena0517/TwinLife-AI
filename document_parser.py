"""
document_parser.py
Gemini multimodal extraction for lab reports, insurance policies and salary slips,
plus pure-Python synthetic sample PDF generators so users can test without personal documents.
"""

from __future__ import annotations

import json
import os
import re
from datetime import date
from typing import Any

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
}
MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB

DOC_TYPES = ("auto", "lab_report", "insurance_policy", "salary_slip")

EXPECTED_FIELDS: dict[str, list[tuple[str, str]]] = {
    "lab_report": [
        ("ap_hi", "Systolic BP"),
        ("ap_lo", "Diastolic BP"),
        ("cholesterol", "Cholesterol category"),
        ("blood_glucose_level", "Fasting glucose"),
        ("hba1c", "HbA1c"),
    ],
    "insurance_policy": [
        ("sum_insured", "Health sum insured"),
        ("annual_premium", "Annual premium"),
        ("existing_riders", "Riders"),
    ],
    "salary_slip": [
        ("income", "Monthly net income"),
    ],
}

FIELD_META: dict[tuple[str, str], tuple[str, str]] = {
    ("health", "age"): ("Age", "years"),
    ("health", "height_cm"): ("Height", "cm"),
    ("health", "weight_kg"): ("Weight", "kg"),
    ("health", "ap_hi"): ("Systolic BP", "mmHg"),
    ("health", "ap_lo"): ("Diastolic BP", "mmHg"),
    ("health", "cholesterol"): ("Cholesterol category (1-3)", "level"),
    ("health", "gluc"): ("Glucose category (1-3)", "level"),
    ("health", "blood_glucose_level"): ("Fasting glucose", "mg/dL"),
    ("health", "hba1c"): ("HbA1c", "%"),
    ("health", "conditions"): ("Diagnosed conditions", ""),
    ("finance", "income"): ("Monthly income", "INR/month"),
    ("finance", "fixed_expenses"): ("Fixed expenses", "INR/month"),
    ("finance", "emis"): ("Loan EMIs", "INR/month"),
    ("insurance", "sum_insured"): ("Health sum insured", "INR"),
    ("insurance", "annual_premium"): ("Annual premium", "INR/year"),
    ("insurance", "existing_riders"): ("Riders", ""),
}

KNOWN_RIDERS = (
    "Critical Illness Rider",
    "Diabetes Care Rider",
    "Hospital Cash Rider",
    "Personal Accident Rider",
)
KNOWN_CONDITIONS = {
    "hypertension",
    "diabetes",
    "heart_disease",
    "heart_attack",
    "stroke",
    "kidney_disease",
    "cancer",
}

EXTRACTION_PROMPT = """You extract structured personal health, insurance, or salary details from an uploaded document (PDF or image) for TwinLife AI.
Return ONLY valid JSON (no markdown fences, no extra prose) with this exact shape:
{
  "doc_type": "lab_report" | "insurance_policy" | "salary_slip" | "unknown",
  "summary": "1-2 short sentences describing what the document is",
  "fields": [
    {
      "domain": "health" | "finance" | "insurance",
      "field": "<exact allowed field name>",
      "value": <number | string | list of strings>,
      "confidence": "high" | "medium" | "low",
      "note": "brief explanation of how this value was read or mapped",
      "source_text": "exact short snippet from the document"
    }
  ],
  "extra_notes": ["important un-modeled details such as co-pay, waiting period, room-rent cap, exclusions, LDL/HDL/triglycerides, gross salary, TDS, EPF"],
  "warnings": ["any ambiguity, low legibility, or conflicting figures"]
}

Allowed (domain, field) pairs:
- Health (for lab reports):
  - ("health", "age"): integer 1..120
  - ("health", "height_cm"): number in cm
  - ("health", "weight_kg"): number in kg
  - ("health", "ap_hi"): systolic BP mmHg (70..250)
  - ("health", "ap_lo"): diastolic BP mmHg (40..150)
  - ("health", "cholesterol"): integer category 1 (total <200 mg/dL normal), 2 (200-239 above normal), 3 (>=240 high)
  - ("health", "gluc"): integer category 1 (fasting <100 mg/dL normal), 2 (100-125 above normal), 3 (>=126 high)
  - ("health", "blood_glucose_level"): fasting blood glucose in mg/dL (40..400)
  - ("health", "hba1c"): HbA1c percentage (2.1..20)
  - ("health", "conditions"): list of explicitly diagnosed condition codes from [hypertension, diabetes, heart_disease, heart_attack, stroke, kidney_disease, cancer]
- Finance (for salary slips):
  - ("finance", "income"): monthly net take-home / in-hand salary in INR (numeric, no commas)
  - ("finance", "emis"): monthly loan EMI deduction in INR (only if explicitly shown as a loan EMI)
  - ("finance", "fixed_expenses"): do NOT include tax/TDS/PF here; omit unless clearly a recurring living expense
- Insurance (for insurance policies):
  - ("insurance", "sum_insured"): base health sum insured in INR (numeric)
  - ("insurance", "annual_premium"): annual health policy premium in INR (if monthly is shown, multiply by 12 and note it)
  - ("insurance", "existing_riders"): list matching only from ["Critical Illness Rider", "Diabetes Care Rider", "Hospital Cash Rider", "Personal Accident Rider"]

Rules:
- NEVER invent, guess, or estimate a value not explicitly present in the document (exception: mapping total cholesterol mg/dL or fasting glucose mg/dL into the documented 1/2/3 category).
- Always extract Indian policy terms like co-pay, waiting periods, room-rent sub-limits, exclusions, restoration benefits, and renewal date into extra_notes (and policy details clearly).
- If a document has a renewal date (YYYY-MM-DD), include it clearly inside extra_notes (e.g. "Renewal date: 2027-03-15").
- For salary slips, put Gross Salary, EPF, Professional Tax, and TDS/income tax into extra_notes, and use Net Take-Home / In-Hand pay as ("finance", "income").
- Include only fields you actually found. Never return null values.
"""


def _friendly_error(exc: Exception) -> str:
    msg = str(exc).lower()
    if "gemini_api_key" in msg:
        return "Gemini API key is not configured on the server."
    if "429" in msg or "resource_exhausted" in msg or "rate limit" in msg:
        return "Gemini rate limit reached. Please wait a minute and try again."
    if "404" in msg or "not found" in msg:
        return "The configured Gemini model is unavailable."
    return "Could not extract data from this document. Try a clearer PDF or image."


def _to_number(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        cleaned = re.sub(r"[,₹\s]", "", value)
        cleaned = re.sub(r"(?i)(rs\.?|inr|mg/dl|mmhg|%|kg|cm)", "", cleaned)
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


def _validate_field(domain: str, field: str, raw_value: Any) -> tuple[bool, Any]:
    if (domain, field) not in FIELD_META:
        return False, None
    if field == "existing_riders":
        if not isinstance(raw_value, list):
            return False, None
        lower_map = {r.lower(): r for r in KNOWN_RIDERS}
        cleaned = []
        for item in raw_value:
            key = str(item).strip().lower()
            if key in lower_map and lower_map[key] not in cleaned:
                cleaned.append(lower_map[key])
            else:
                for known_lower, canonical in lower_map.items():
                    if known_lower.replace(" rider", "") in key and canonical not in cleaned:
                        cleaned.append(canonical)
        return bool(cleaned), cleaned
    if field == "conditions":
        if not isinstance(raw_value, list):
            return False, None
        cleaned = [
            c for c in dict.fromkeys(str(x).strip().lower().replace(" ", "_") for x in raw_value)
            if c in KNOWN_CONDITIONS
        ]
        return bool(cleaned), cleaned

    num = _to_number(raw_value)
    if num is None:
        return False, None
    bounds: dict[str, tuple[float, float, bool]] = {
        "age": (1, 120, True),
        "height_cm": (100, 230, False),
        "weight_kg": (25, 250, False),
        "ap_hi": (70, 250, False),
        "ap_lo": (40, 150, False),
        "cholesterol": (1, 3, True),
        "gluc": (1, 3, True),
        "blood_glucose_level": (40, 400, False),
        "hba1c": (2.1, 20, False),
        "income": (1, 1e9, False),
        "fixed_expenses": (0, 1e10, False),
        "emis": (0, 1e10, False),
        "sum_insured": (0, 1e10, False),
        "annual_premium": (0, 1e9, False),
    }
    lo, hi, is_int = bounds[field]
    if num < lo or num > hi:
        return False, None
    if is_int:
        return True, int(round(num))
    return True, round(num, 2 if field in ("hba1c", "height_cm", "weight_kg") else 0)


def _current_value(current_inputs: dict | None, domain: str, field: str) -> Any:
    if not current_inputs:
        return None
    section = current_inputs.get(f"{domain}_inputs") or current_inputs.get(domain) or {}
    return section.get(field)


def extract_document(
    data: bytes,
    mime_type: str,
    doc_type: str = "auto",
    current_inputs: dict | None = None,
) -> dict[str, Any]:
    """Send a PDF or image to Gemini multimodal and return validated, reviewable fields."""
    if mime_type not in ALLOWED_MIME_TYPES:
        raise ValueError(f"Unsupported file type: {mime_type}. Upload a PDF, PNG, JPEG or WebP.")
    if not data:
        raise ValueError("Uploaded file is empty.")
    if len(data) > MAX_FILE_BYTES:
        raise ValueError("File exceeds the 10 MB limit.")

    api_key = os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY environment variable not set.")

    hint = (
        f"Expected document type hint: {doc_type}."
        if doc_type in ("lab_report", "insurance_policy", "salary_slip")
        else "Detect whether this is a lab_report, insurance_policy, salary_slip, or unknown."
    )
    client = genai.Client(api_key=api_key)
    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=[
                types.Content(
                    role="user",
                    parts=[
                        types.Part.from_bytes(data=data, mime_type=mime_type),
                        types.Part.from_text(text=f"{hint} Extract all supported fields as JSON."),
                    ],
                )
            ],
            config=types.GenerateContentConfig(
                system_instruction=EXTRACTION_PROMPT,
                temperature=0.0,
                max_output_tokens=2048,
            ),
        )
        parts = response.candidates[0].content.parts or []
        raw_text = "".join(p.text or "" for p in parts).strip()
        raw_text = re.sub(r"^```(?:json)?\s*", "", raw_text)
        raw_text = re.sub(r"\s*```$", "", raw_text)
        match = re.search(r"\{.*\}", raw_text, re.DOTALL)
        if not match:
            raise RuntimeError("Gemini did not return JSON.")
        parsed = json.loads(match.group(0))
    except Exception as exc:
        raise RuntimeError(_friendly_error(exc)) from exc

    detected = str(parsed.get("doc_type") or "unknown")
    if detected not in ("lab_report", "insurance_policy", "salary_slip"):
        detected = doc_type if doc_type in ("lab_report", "insurance_policy", "salary_slip") else "unknown"

    seen: set[tuple[str, str]] = set()
    fields: list[dict[str, Any]] = []
    warnings: list[str] = [str(w).strip() for w in (parsed.get("warnings") or []) if str(w).strip()]

    for item in parsed.get("fields") or []:
        if not isinstance(item, dict):
            continue
        domain = str(item.get("domain") or "").strip().lower()
        field = str(item.get("field") or "").strip()
        ok, clean_value = _validate_field(domain, field, item.get("value"))
        if not ok:
            warnings.append(f"Skipped unverified value for '{field}'.")
            continue
        if (domain, field) in seen:
            continue
        seen.add((domain, field))
        label, unit = FIELD_META[(domain, field)]
        confidence = str(item.get("confidence") or "medium").lower()
        if confidence not in ("high", "medium", "low"):
            confidence = "medium"
        fields.append({
            "domain": domain,
            "field": field,
            "label": label,
            "value": clean_value,
            "current": _current_value(current_inputs, domain, field),
            "unit": unit,
            "confidence": confidence,
            "note": str(item.get("note") or "").strip()[:240],
            "source_text": str(item.get("source_text") or "").strip()[:180],
        })

    # Derive cholesterol / glucose categories automatically if missing or reinforce mapping.
    found_keys = {f["field"] for f in fields}
    missing = [label for key, label in EXPECTED_FIELDS.get(detected, []) if key not in found_keys]
    extra_notes = [str(n).strip() for n in (parsed.get("extra_notes") or []) if str(n).strip()][:12]

    return {
        "doc_type": detected,
        "summary": str(parsed.get("summary") or f"Extracted {len(fields)} field(s) from document.").strip(),
        "fields": fields,
        "extra_notes": extra_notes,
        "missing": missing,
        "warnings": warnings[:8],
    }


def fields_to_event(doc_type: str, summary: str, confirmed_fields: list[dict[str, Any]]) -> dict[str, Any]:
    """Convert confirmed document fields into a single LifeEvent payload compatible with apply_life_events."""
    ops: list[dict[str, Any]] = []
    domains: set[str] = set()
    for item in confirmed_fields:
        domain = item["domain"]
        field = item["field"]
        value = item["value"]
        ok, clean = _validate_field(domain, field, value)
        if not ok:
            raise ValueError(f"Invalid value for {domain}.{field}")
        if field in ("existing_riders", "conditions"):
            ops.append({"domain": domain, "field": field, "mode": "set", "value": clean})
        else:
            ops.append({"domain": domain, "field": field, "mode": "set", "value": clean})
        domains.add(domain)

    pretty_doc = {
        "lab_report": "lab report",
        "insurance_policy": "insurance policy",
        "salary_slip": "salary slip",
    }.get(doc_type, "document")
    event_summary = summary.strip() or f"Imported {len(ops)} field(s) from {pretty_doc}"
    if len(event_summary) > 140:
        event_summary = event_summary[:137] + "..."
    ordered = [d for d in ("health", "finance", "insurance") if d in domains] or ["finance"]
    return {
        "type": "document",
        "summary": event_summary,
        "ops": ops,
        "commitment": None,
        "needs": None,
        "log": False,
        "domains": ordered,
        "doc_type": doc_type,
    }


# ---------------------------------------------------------------------------
#  PURE-PYTHON SYNTHETIC SAMPLE PDFs (zero external dependencies)
# ---------------------------------------------------------------------------
def _pdf_escape(text: str) -> str:
    ascii_text = text.encode("ascii", errors="replace").decode("ascii")
    return ascii_text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _build_pdf(title: str, subtitle: str, rows: list[tuple[str, str]], notes: list[str]) -> bytes:
    """Build a valid single-page PDF 1.4 using standard Helvetica Type1 fonts."""
    cmds: list[str] = [
        # Subtle border frame
        "0.75 w 0.65 0.55 0.25 RG 36 36 540 720 re S",
        # Watermark header bar
        "0.96 0.94 0.88 rg 46 710 520 34 re f",
        "BT /F2 10 Tf 0.45 0.30 0.08 rg 58 723 Td (SYNTHETIC SAMPLE DOCUMENT - FOR TWINLIFE AI DEMO TESTING ONLY) Tj ET",
        # Title & subtitle
        f"BT /F2 20 Tf 0.08 0.07 0.05 rg 52 672 Td ({_pdf_escape(title)}) Tj ET",
        f"BT /F1 11 Tf 0.35 0.32 0.28 rg 52 652 Td ({_pdf_escape(subtitle)}) Tj ET",
        "0.5 w 0.82 0.72 0.42 RG 52 640 m 560 640 l S",
    ]

    y = 610
    for idx, (label, value) in enumerate(rows):
        if idx % 2 == 0:
            cmds.append(f"0.97 0.96 0.94 rg 52 {y - 8} 508 24 re f")
        cmds.append(f"BT /F2 11 Tf 0.18 0.16 0.14 rg 62 {y} Td ({_pdf_escape(label)}) Tj ET")
        cmds.append(f"BT /F1 11 Tf 0.05 0.05 0.05 rg 285 {y} Td ({_pdf_escape(value)}) Tj ET")
        y -= 28

    y -= 18
    cmds.append(f"0.5 w 0.82 0.72 0.42 RG 52 {y + 12} m 560 {y + 12} l S")
    cmds.append(f"BT /F2 11 Tf 0.18 0.16 0.14 rg 52 {y - 4} Td (Notes & Additional Details) Tj ET")
    y -= 24
    for note in notes:
        cmds.append(f"BT /F1 10 Tf 0.30 0.28 0.25 rg 56 {y} Td (- {_pdf_escape(note)}) Tj ET")
        y -= 17

    cmds.append(
        "BT /F1 9 Tf 0.50 0.46 0.40 rg 52 54 Td "
        "(Generated synthetically by TwinLife AI. Contains no real patient, policy or payroll data.) Tj ET"
    )

    stream = "\n".join(cmds).encode("ascii")
    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
        f"6 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode("ascii") + stream + b"\nendstream\nendobj\n",
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)
    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    pdf.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(pdf)


SAMPLE_DOCUMENTS: dict[str, dict[str, Any]] = {
    "lab_report": {
        "key": "lab_report",
        "doc_type": "lab_report",
        "title": "Sample Lab Report",
        "filename": "synthetic_lab_report.pdf",
        "description": "BP 138/88, Total Cholesterol 226 mg/dL, Fasting Glucose 118 mg/dL, HbA1c 6.2%, vitals.",
        "pdf_title": "Cardiometabolic Diagnostic Lab Report",
        "pdf_subtitle": "Apollo Care Labs (Synthetic) | Report Date: 2026-12-10 | Patient: Demo Profile",
        "rows": [
            ("Age / Sex", "42 years / Male"),
            ("Height / Weight", "172 cm / 82 kg"),
            ("Blood Pressure", "138 / 88 mmHg (Stage 1)"),
            ("Total Cholesterol", "226 mg/dL (Above Normal, Ref < 200)"),
            ("Fasting Blood Glucose", "118 mg/dL (Pre-diabetes, Ref 70-99)"),
            ("HbA1c (3-month avg)", "6.2 % (Pre-diabetes, Ref < 5.7%)"),
            ("LDL Cholesterol", "148 mg/dL (Borderline High)"),
            ("HDL Cholesterol", "42 mg/dL (Low-normal)"),
            ("Triglycerides", "185 mg/dL (Borderline High)"),
        ],
        "notes": [
            "Fasting sample collected after 10 hours overnight fast.",
            "Suggested follow-up: repeat HbA1c and lipid panel in 3 months.",
            "Lifestyle advice: brisk walking 150 min/week, limit salt < 5 g/day.",
        ],
    },
    "insurance_policy": {
        "key": "insurance_policy",
        "doc_type": "insurance_policy",
        "title": "Sample Health Policy",
        "filename": "synthetic_health_policy.pdf",
        "description": "Sum insured Rs.10L, annual premium Rs.22,500, renewal 2027-03-15, 2 riders, co-pay & waiting period.",
        "pdf_title": "Health Insurance Policy Schedule",
        "pdf_subtitle": "ShieldCare General Insurance (Synthetic) | Policy No: DEMO-HL-482910",
        "rows": [
            ("Policy Type", "Individual Health Indemnity"),
            ("Health Sum Insured", "Rs. 10,00,000"),
            ("Annual Premium", "Rs. 22,500 per year (incl. GST)"),
            ("Policy Period", "2026-03-16 to 2027-03-15"),
            ("Renewal Date", "2027-03-15"),
            ("Rider 1", "Critical Illness Rider (Included)"),
            ("Rider 2", "Personal Accident Rider (Included)"),
            ("Co-pay Clause", "10% co-pay on admissible claims"),
            ("Room Rent Cap", "Rs. 5,000 per day (single private room)"),
        ],
        "notes": [
            "Pre-existing disease waiting period: 24 months continuous cover.",
            "Specific illness waiting period: 24 months (cataract, hernia, knee replacement).",
            "No-claim bonus: 10% increase in sum insured per claim-free year up to 50%.",
            "Restoration benefit: 100% restore once per policy year for unrelated illness.",
        ],
    },
    "salary_slip": {
        "key": "salary_slip",
        "doc_type": "salary_slip",
        "title": "Sample Salary Slip",
        "filename": "synthetic_salary_slip.pdf",
        "description": "Gross Rs.1,42,000/mo, deductions Rs.24,000, Net in-hand Rs.1,18,000/mo.",
        "pdf_title": "Monthly Salary Slip - November 2026",
        "pdf_subtitle": "Apex Tech Solutions Pvt Ltd (Synthetic) | Employee ID: DEMO-1042",
        "rows": [
            ("Basic Salary", "Rs. 71,000"),
            ("House Rent Allowance (HRA)", "Rs. 35,500"),
            ("Special Allowance", "Rs. 35,500"),
            ("Gross Monthly Earnings", "Rs. 1,42,000"),
            ("Employee Provident Fund (EPF)", "Rs. 3,600"),
            ("Professional Tax", "Rs. 200"),
            ("Income Tax / TDS", "Rs. 20,200"),
            ("Total Deductions", "Rs. 24,000"),
            ("Net Take-Home (In-Hand) Pay", "Rs. 1,18,000"),
        ],
        "notes": [
            "Net monthly salary credited to bank account on 2026-11-30.",
            "Tax regime selected: Old Regime (eligible for 80C and 80CCD(1B)).",
            "Annualized gross CTC equivalent: approx. Rs. 17,04,000.",
        ],
    },
}


def list_sample_documents() -> list[dict[str, str]]:
    return [
        {k: v[k] for k in ("key", "doc_type", "title", "filename", "description")}
        for v in SAMPLE_DOCUMENTS.values()
    ]


def generate_sample_pdf(key: str) -> tuple[bytes, str]:
    meta = SAMPLE_DOCUMENTS.get(key)
    if meta is None:
        raise KeyError(f"Unknown sample document: {key}")
    pdf_bytes = _build_pdf(meta["pdf_title"], meta["pdf_subtitle"], meta["rows"], meta["notes"])
    return pdf_bytes, meta["filename"]


def default_today_iso() -> str:
    return date.today().isoformat()
