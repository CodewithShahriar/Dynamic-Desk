import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysISO(days: number, fromDate?: string): string {
  const base = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date();
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

export function formatShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function daysSince(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  const diff = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

// ============================================================================
// SPAM-WORD SCANNER
// ============================================================================
const SPAM_PHRASES = [
  "free",
  "guaranteed",
  "guarantee",
  "urgent",
  "act now",
  "100%",
  "risk-free",
  "risk free",
  "no obligation",
  "limited time",
  "click here",
  "buy now",
  "winner",
  "congratulations",
  "cash bonus",
  "double your",
  "earn extra",
  "miracle",
  "promise you",
  "no catch",
  "exclusive deal",
  "best price",
  "cheap",
  "lowest price",
  "dear friend",
  "as seen on",
  "unsubscribe",
];

export type SpamRiskLevel = "Low" | "Medium" | "High";

export interface SpamAnalysis {
  risk: SpamRiskLevel;
  score: number;
  matches: string[];
  exclamationCount: number;
  allCapsWords: string[];
}

export function analyzeSpamRisk(subject: string, body: string): SpamAnalysis {
  const combined = `${subject}\n${body}`;
  const lower = combined.toLowerCase();

  const matches: string[] = [];
  for (const phrase of SPAM_PHRASES) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(lower) || (phrase === "100%" && lower.includes("100%"))) {
      matches.push(phrase);
    }
  }

  const exclamationCount = (combined.match(/!/g) || []).length;
  const allCapsWords = Array.from(
    new Set(
      (combined.match(/\b[A-Z]{3,}\b/g) || []).filter(
        (w) => !["BPO", "CRM", "USA", "CEO", "CTO", "ROI", "FAQ", "KPI", "SOP"].includes(w)
      )
    )
  );

  let score = matches.length * 2;
  if (exclamationCount >= 3) score += 2;
  else if (exclamationCount >= 1) score += 1;
  if (allCapsWords.length >= 2) score += 2;
  else if (allCapsWords.length === 1) score += 1;

  let risk: SpamRiskLevel = "Low";
  if (score >= 6) risk = "High";
  else if (score >= 2) risk = "Medium";

  return {
    risk,
    score,
    matches,
    exclamationCount,
    allCapsWords,
  };
}

export function extractTemplateVariables(text: string): string[] {
  const matches = text.match(/\{\{([a-zA-Z0-9_]+)\}\}/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(2, -2))));
}

export function fillTemplateVariables(
  text: string,
  values: Record<string, string>
): string {
  return text.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (full, key) => {
    const val = values[key];
    return val !== undefined && val.trim() !== "" ? val : full;
  });
}

// ============================================================================
// CSV IMPORT / EXPORT HELPERS
// ============================================================================
export function toCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const escape = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? "" : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escape).join(",")];
  for (const row of rows) {
    lines.push(row.map(escape).join(","));
  }
  return lines.join("\n");
}

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentVal = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentVal += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentVal += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ",") {
        currentRow.push(currentVal.trim());
        currentVal = "";
      } else if (char === "\n" || char === "\r") {
        if (char === "\r" && next === "\n") i++;
        currentRow.push(currentVal.trim());
        if (currentRow.some((cell) => cell !== "")) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentVal = "";
      } else {
        currentVal += char;
      }
    }
  }
  if (currentVal !== "" || currentRow.length > 0) {
    currentRow.push(currentVal.trim());
    if (currentRow.some((cell) => cell !== "")) {
      rows.push(currentRow);
    }
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  return rows.slice(1).map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = row[idx] ?? "";
    });
    return obj;
  });
}
