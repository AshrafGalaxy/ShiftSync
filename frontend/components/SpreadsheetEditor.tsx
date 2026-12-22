"use client";

import { useState, useRef, useCallback, useEffect, ReactNode, KeyboardEvent } from "react";
import { toast } from "sonner";
import {
  ClipboardPaste, Sheet, PencilLine, Plus, Trash2,
  CheckCircle2, XCircle, Loader2, RotateCcw, ArrowRight, Upload
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/utils/supabase/client";

type ColDef = {
  key: string; label: string;
  type: "string" | "integer" | "semisep" | "boolean" | "enum";
  required: boolean; hint: string; options?: string[];
};

const SCHEMA: Record<"rooms" | "faculty" | "workloads", ColDef[]> = {
  rooms: [
    { key: "room_id",  label: "Room ID",   type: "string",  required: true,  hint: "e.g. D201" },
    { key: "type",     label: "Type",      type: "enum",    required: true,  hint: "theory | lab | tutorial | seminar", options: ["theory","practical","lab","classroom","laboratory","tutorial","seminar"] },
    { key: "capacity", label: "Capacity",  type: "integer", required: true,  hint: "e.g. 60" },
    { key: "tags",     label: "Tags",      type: "semisep", required: false, hint: "Projector;Lab" },
  ],
  faculty: [
    { key: "faculty_id",         label: "Faculty ID",       type: "string",  required: true,  hint: "e.g. F001" },
    { key: "name",               label: "Name",             type: "string",  required: true,  hint: "Full name" },
    { key: "max_load_hrs",       label: "Max Load (hrs)",   type: "integer", required: true,  hint: "e.g. 16" },
    { key: "max_continuous_hrs", label: "Max Continuous",   type: "integer", required: false, hint: "e.g. 3" },
    { key: "shift_start",        label: "Shift Start",      type: "integer", required: false, hint: "8 = 8 AM" },
    { key: "shift_end",          label: "Shift End",        type: "integer", required: false, hint: "17 = 5 PM" },
    { key: "class_teacher_for",  label: "Class Teacher For",type: "string",  required: false, hint: "e.g. SY-B" },
  ],
  workloads: [
    { key: "faculty_id",         label: "Faculty ID",       type: "string",  required: true,  hint: "Must match faculty" },
    { key: "subject_code",       label: "Subject Code",     type: "string",  required: true,  hint: "e.g. DS2001" },
    { key: "event_type",         label: "Event Type",       type: "enum",    required: false, hint: "Theory | Lab | Tutorial", options: ["Theory","Lab","Practical","Tutorial"] },
    { key: "target_groups",      label: "Target Groups",    type: "semisep", required: false, hint: "SY B;SY B1" },
    { key: "weekly_hours",       label: "Weekly Hours",     type: "integer", required: true,  hint: "e.g. 3" },
    { key: "consecutive_hours",  label: "Consecutive Hrs",  type: "integer", required: false, hint: "Must divide weekly_hours" },
    { key: "is_online",          label: "Is Online",        type: "boolean", required: false, hint: "true / false" },
    { key: "required_room_tags", label: "Required Tags",    type: "semisep", required: false, hint: "Linux_Lab;Projector" },
    { key: "min_room_capacity",  label: "Min Capacity",     type: "integer", required: false, hint: "Optional seats" },
  ],
};

export function normaliseWorkloadType(raw: string): "Theory" | "Lab" | "Tutorial" {
  const lower = (raw || "theory").trim().toLowerCase();
  if (lower === "lab" || lower === "practical") return "Lab";
  if (lower === "tutorial") return "Tutorial";
  return "Theory";
}

function normaliseRoomType(raw: string): string {
  const lower = (raw || "theory").trim().toLowerCase();
  if (lower === "practical" || lower === "lab" || lower === "laboratory") return "lab";
  if (lower === "classroom" || lower === "theory") return "theory";
  if (lower === "tutorial") return "tutorial";
  if (lower === "seminar") return "seminar";
  return lower;
}

function validateRow(row: Record<string, string>, schema: ColDef[], type: "rooms" | "faculty" | "workloads"): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const col of schema) {
    const val = (row[col.key] ?? "").trim();
    if (col.required && !val) { errors[col.key] = "Required"; continue; }
    if (!val) continue;
    if (col.type === "integer") {
      if (!/^-?\d+$/.test(val)) {
        errors[col.key] = "Integer only";
      } else {
        const n = parseInt(val, 10);
        if (["capacity", "max_load_hrs", "max_continuous_hrs", "weekly_hours", "consecutive_hours", "min_room_capacity"].includes(col.key) && n <= 0) {
          errors[col.key] = "Must be > 0";
        }
        if (["shift_start", "shift_end"].includes(col.key) && (n < 0 || n > 23)) {
          errors[col.key] = "0 to 23";
        }
      }
    }
    if (col.type === "boolean" && !["true","false"].includes(val.toLowerCase())) errors[col.key] = "true or false";
    if (col.type === "enum" && col.options && !col.options.map(o => o.toLowerCase()).includes(val.toLowerCase())) {
      errors[col.key] = col.options.join(" | ");
    }
  }

  if (type === "faculty" && !errors.shift_start && !errors.shift_end) {
    const s = row.shift_start?.trim() ? parseInt(row.shift_start, 10) : 8;
    const e = row.shift_end?.trim() ? parseInt(row.shift_end, 10) : 16;
    if (s >= e) errors.shift_end = "Must be > shift_start";
  }

  if (type === "workloads" && !errors.weekly_hours && !errors.consecutive_hours) {
    const wh = parseInt(row.weekly_hours ?? "0", 10);
    const ch = row.consecutive_hours?.trim() ? parseInt(row.consecutive_hours, 10) : 1;
    if (wh > 0 && ch > 0 && wh % ch !== 0) {
      errors.consecutive_hours = "Must divide weekly_hours";
    }
  }

  return errors;
}

function PreviewGrid({ schema, rows, rowErrors }: {
  schema: ColDef[];
  rows: Record<string, string>[];
  rowErrors: Record<string, string>[];
}) {
  const errorCount = rowErrors.filter(e => Object.keys(e).length > 0).length;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{rows.length} rows parsed</span>
        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
          errorCount === 0
            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
            : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400"
        }`}>
          {errorCount === 0 ? "All rows valid" : `${errorCount} rows have errors`}
        </span>
      </div>
      <div className="overflow-x-auto max-h-52">
        <table className="w-full text-xs">
          <thead className="sticky top-0">
            <tr className="bg-slate-100 dark:bg-slate-900">
              <th className="px-2 py-2 text-slate-400 font-normal w-8 text-center">#</th>
              {schema.map(col => (
                <th key={col.key} className="px-3 py-2 text-left font-mono font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {col.key}{col.required && <span className="text-red-500 ml-0.5">*</span>}
                </th>
              ))}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {rows.map((row, i) => {
              const errors = rowErrors[i] ?? {};
              const hasErr = Object.keys(errors).length > 0;
              return (
                <tr key={i} className={hasErr ? "bg-red-50/50 dark:bg-red-900/10" : "hover:bg-slate-50/50 dark:hover:bg-slate-900/20"}>
                  <td className="px-2 py-2 text-center text-slate-400 tabular-nums">{i + 1}</td>
                  {schema.map(col => {
                    const val = row[col.key] ?? "";
                    const err = errors[col.key];
                    return (
                      <td key={col.key} className={`px-3 py-2 font-mono whitespace-nowrap ${err ? "bg-red-50 dark:bg-red-900/20 border-l-2 border-red-400" : ""}`}>
                        {err ? (
                          <span className="flex items-center gap-1.5">
                            <span className="line-through opacity-40 text-slate-500">{val || "empty"}</span>
                            <span className="text-[10px] bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 px-1.5 py-0.5 rounded">{err}</span>
                          </span>
                        ) : (
                          <span className={val ? "text-slate-700 dark:text-slate-200" : "text-slate-300 dark:text-slate-600 italic"}>
                            {val || "—"}
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-2 py-2 text-center">
                    {hasErr ? <XCircle className="w-3.5 h-3.5 text-red-500 inline" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 inline" />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

async function submitRows(
  supabase: ReturnType<typeof createClient>,
  type: "rooms" | "faculty" | "workloads",
  rows: Record<string, string>[]
) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in.");

  const { data: profile } = await supabase.from("profiles").select("institution_id").eq("id", user.id).single();
  if (!profile?.institution_id) throw new Error("Complete Global Settings first to create your institution.");
  const instId = profile.institution_id;

  if (type === "rooms") {
    const payloads = rows.filter(r => r.room_id?.trim()).map(row => ({
      institution_id: instId,
      name: row.room_id.trim(),
      type: normaliseRoomType(row.type || "theory"),
      capacity: parseInt(row.capacity, 10),
      tags: row.tags ? row.tags.split(";").map(t => t.trim()).filter(Boolean) : [],
      is_archived: false,
    }));
    if (!payloads.length) throw new Error("No valid room rows.");
    const { error } = await supabase.from("rooms").insert(payloads);
    if (error) throw new Error(error.message);
    toast.success(`Added ${payloads.length} room(s)`);
  }

  if (type === "faculty") {
    const seen = new Set<string>();
    const payloads = rows.filter(r => r.faculty_id?.trim()).map(row => {
      const code = row.faculty_id.trim();
      if (seen.has(code)) throw new Error(`Duplicate faculty_id '${code}' in batch.`);
      seen.add(code);
      const start = row.shift_start?.trim() ? parseInt(row.shift_start, 10) : 8;
      const end = row.shift_end?.trim() ? parseInt(row.shift_end, 10) : 16;
      const shift: number[] = [];
      for (let i = start; i <= end; i++) shift.push(i);
      return {
        institution_id: instId,
        profile_id: null,
        name: (row.name || code).trim(),
        faculty_csv_id: code,
        max_load_hrs: parseInt(row.max_load_hrs, 10),
        max_continuous_hrs: row.max_continuous_hrs?.trim() ? parseInt(row.max_continuous_hrs, 10) : 3,
        shift_hours: shift,
        class_teacher_for: row.class_teacher_for?.trim() || null,
        blocked_slots: [],
        is_archived: false,
      };
    });
    if (!payloads.length) throw new Error("No valid faculty rows.");
    const { error } = await supabase.from("faculty_settings").insert(payloads);
    if (error) throw new Error(error.message);
    toast.success(`Added ${payloads.length} faculty member(s)`);
  }

  if (type === "workloads") {
    const { data: fData, error: fErr } = await supabase
      .from("faculty_settings")
      .select("id,faculty_csv_id")
      .eq("institution_id", instId)
      .eq("is_archived", false);
    if (fErr) throw new Error(fErr.message);
    if (!fData?.length) throw new Error("Upload Faculty first — no active faculty found for this institution.");
    const fMap: Record<string, string> = {};
    fData.forEach(f => { if (f.faculty_csv_id) fMap[f.faculty_csv_id] = f.id; });

    const skipped: string[] = [];
    const payloads = rows.filter(row => {
      const id = row.faculty_id?.trim();
      if (!id || !fMap[id]) { if (id) skipped.push(id); return false; }
      return true;
    }).map(row => ({
      institution_id: instId,
      faculty_id: fMap[row.faculty_id.trim()],
      subject_code: (row.subject_code || "").trim(),
      type: normaliseWorkloadType(row.event_type || "Theory"),
      target_groups: row.target_groups ? row.target_groups.split(";").map(t => t.trim()).filter(Boolean) : [],
      weekly_hours: parseInt(row.weekly_hours, 10),
      consecutive_hours: row.consecutive_hours?.trim() ? parseInt(row.consecutive_hours, 10) : 1,
      min_room_capacity: row.min_room_capacity?.trim() ? parseInt(row.min_room_capacity, 10) : null,
      is_online: (row.is_online || "").trim().toLowerCase() === "true",
      required_tags: row.required_room_tags ? row.required_room_tags.split(";").map(t => t.trim()).filter(Boolean) : [],
    }));
    if (!payloads.length) throw new Error(skipped.length ? `No matching active faculty IDs: ${skipped.join(", ")}` : "No valid workload rows.");
    const { error } = await supabase.from("workloads").insert(payloads);
    if (error) throw new Error(error.message);
    if (skipped.length) {
      toast.warning(`Added ${payloads.length} workload(s). Skipped: ${skipped.join(", ")}`);
    } else {
      toast.success(`Added ${payloads.length} workload(s)`);
    }
  }
}

function PasteMode({ type, schema, onSuccess }: { type: "rooms" | "faculty" | "workloads"; schema: ColDef[]; onSuccess?: () => void }) {
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [rowErrors, setRowErrors] = useState<Record<string, string>[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPasted, setIsPasted] = useState(false);
  const [supabase] = useState(() => createClient());

  const handlePaste = useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    const raw = e.clipboardData.getData("text/plain");
    const lines = raw.split(/\r?\n/).map(l => l.trimEnd()).filter(l => l.trim());
    if (lines.length === 0) {
      toast.warning("Clipboard was empty.");
      return;
    }

    let dataLines = lines;
    const firstCells = lines[0].split("\t").map(c => c.trim().toLowerCase());
    const schemaKeys = schema.map(c => c.key.toLowerCase());
    const requiredKeys = schema.filter(c => c.required).map(c => c.key.toLowerCase());
    const looksLikeHeader = requiredKeys.every(k => firstCells.includes(k)) && firstCells.some(c => schemaKeys.includes(c));
    if (looksLikeHeader) dataLines = lines.slice(1);

    const parsed: Record<string, string>[] = dataLines.map(line => {
      const cells = line.split("\t");
      const row: Record<string, string> = {};
      schema.forEach((col, idx) => { row[col.key] = (cells[idx] ?? "").trim(); });
      return row;
    });

    const errors = parsed.map(row => validateRow(row, schema, type));
    setRows(parsed);
    setRowErrors(errors);
    setIsPasted(true);
  }, [schema, type]);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      await submitRows(supabase, type, rows);
      setRows([]); setRowErrors([]); setIsPasted(false);
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      toast.error("Submit failed", { description: err instanceof Error ? err.message : "Unknown error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const allValid = rows.length > 0 && rowErrors.every(e => Object.keys(e).length === 0);

  return (
    <div className="space-y-4">
      <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
        <p className="text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wider">Paste column order (fixed):</p>
        <div className="flex flex-wrap gap-1.5">
          {schema.map((col, i) => (
            <span key={col.key} className="inline-flex items-center gap-1 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded">
              <span className="text-slate-400">{i + 1}.</span>
              <span className="text-slate-700 dark:text-slate-200">{col.key}</span>
              {col.required && <span className="text-red-500">*</span>}
            </span>
          ))}
        </div>
        <p className="text-[11px] text-slate-400 mt-2">
          Select data in Excel / Google Sheets, copy, click below, and paste. Headers are optional. Use semicolons (;) for arrays.
        </p>
      </div>

      {!isPasted ? (
        <div className="relative">
          <textarea
            value=""
            onChange={() => {}}
            onPaste={handlePaste}
            aria-label="Paste spreadsheet cells"
            placeholder="Click here, then paste your copied cells (Ctrl+V)..."
            className="w-full h-32 px-4 py-3 text-sm font-mono border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-blue-400 dark:focus:border-blue-500 resize-none transition-colors"
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none gap-2">
            <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center">
              <ClipboardPaste className="w-5 h-5 text-blue-500 dark:text-blue-400" />
            </div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Click above, then paste</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <PreviewGrid schema={schema} rows={rows} rowErrors={rowErrors} />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="flex items-center gap-1.5"
              onClick={() => { setRows([]); setRowErrors([]); setIsPasted(false); }}>
              <RotateCcw className="w-3.5 h-3.5" /> Paste Again
            </Button>
            <Button size="sm"
              disabled={!allValid || isSubmitting}
              onClick={handleSubmit}
              className={`flex-1 flex items-center justify-center gap-1.5 ${
                allValid ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
              }`}>
              {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                : allValid ? <><CheckCircle2 className="w-4 h-4" /> Submit {rows.length} rows <ArrowRight className="w-3.5 h-3.5" /></>
                : <><XCircle className="w-4 h-4" /> Fix errors first</>}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function SheetMode({ type, schema, onSuccess }: { type: "rooms" | "faculty" | "workloads"; schema: ColDef[]; onSuccess?: () => void }) {
  const emptyRow = () => Object.fromEntries(schema.map(c => [c.key, ""]));
  const [rows, setRows] = useState<Record<string, string>[]>([emptyRow()]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[][]>([]);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [supabase] = useState(() => createClient());

  useEffect(() => () => {
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
  }, []);

  const rowErrors = rows.map(r => validateRow(r, schema, type));
  const filledRows = rows.filter(r => schema.some(c => (r[c.key] || "").trim()));
  const allValid = filledRows.length > 0 && filledRows.every(r => Object.keys(validateRow(r, schema, type)).length === 0);

  const updateCell = (ri: number, key: string, val: string) => {
    setRows(prev => prev.map((r, i) => i === ri ? { ...r, [key]: val } : r));
  };

  const addRow = () => setRows(prev => [...prev, emptyRow()]);

  const deleteRow = (ri: number) => {
    setRows(prev => prev.length === 1 ? [emptyRow()] : prev.filter((_, i) => i !== ri));
  };

  const focusLater = (ri: number, ci: number) => {
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = setTimeout(() => inputRefs.current[ri]?.[ci]?.focus(), 30);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>, ri: number, ci: number) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const nextCi = e.shiftKey ? ci - 1 : ci + 1;
      if (nextCi >= 0 && nextCi < schema.length) {
        inputRefs.current[ri]?.[nextCi]?.focus();
      } else if (!e.shiftKey && nextCi >= schema.length) {
        if (ri + 1 >= rows.length) {
          setRows(prev => [...prev, emptyRow()]);
          focusLater(ri + 1, 0);
        } else {
          inputRefs.current[ri + 1]?.[0]?.focus();
        }
      } else if (e.shiftKey && nextCi < 0 && ri > 0) {
        inputRefs.current[ri - 1]?.[schema.length - 1]?.focus();
      }
    }
    if (e.key === "Enter" && ci === schema.length - 1) {
      e.preventDefault();
      const isEmpty = schema.every(c => !(rows[ri][c.key] || "").trim());
      if (!isEmpty) {
        setRows(prev => [...prev, emptyRow()]);
        focusLater(ri + 1, 0);
      }
    }
    if (e.key === "Delete" || (e.key === "Backspace" && e.metaKey)) {
      const isEmpty = schema.every(c => !(rows[ri][c.key] || "").trim());
      if (isEmpty && rows.length > 1) deleteRow(ri);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      await submitRows(supabase, type, filledRows);
      setRows([emptyRow()]);
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      toast.error("Submit failed", { description: err instanceof Error ? err.message : "Unknown error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Type directly into cells. <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[10px] font-mono">Tab</kbd> moves across,{" "}
        <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[10px] font-mono">Enter</kbd> adds a new row.
      </p>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-900">
                <th className="px-2 py-2 text-slate-400 font-normal w-8 text-center">#</th>
                {schema.map(col => (
                  <th key={col.key} className="px-2 py-2 text-left font-mono font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap min-w-[100px]">
                    {col.key}{col.required && <span className="text-red-500 ml-0.5">*</span>}
                  </th>
                ))}
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {rows.map((row, ri) => {
                const errors = rowErrors[ri] ?? {};
                return (
                  <tr key={ri} className="group hover:bg-slate-50/50 dark:hover:bg-slate-900/20">
                    <td className="px-2 py-1 text-center text-slate-400 tabular-nums">{ri + 1}</td>
                    {schema.map((col, ci) => {
                      const err = errors[col.key];
                      return (
                        <td key={col.key} className={`px-1 py-1 align-top ${err ? "bg-red-50/50 dark:bg-red-900/10" : ""}`}>
                          <input
                            ref={el => { if (!inputRefs.current[ri]) inputRefs.current[ri] = []; inputRefs.current[ri][ci] = el; }}
                            value={row[col.key] ?? ""}
                            aria-label={`Row ${ri + 1} ${col.label}`}
                            onChange={e => updateCell(ri, col.key, e.target.value)}
                            onKeyDown={e => handleKeyDown(e, ri, ci)}
                            placeholder={col.hint}
                            className={`w-full px-2 py-1.5 text-xs font-mono bg-transparent border rounded focus:outline-none focus:ring-1 transition-colors placeholder:text-slate-300 dark:placeholder:text-slate-700 ${
                              err
                                ? "border-red-300 dark:border-red-700 focus:ring-red-400 dark:focus:ring-red-600 text-red-700 dark:text-red-400"
                                : "border-transparent focus:border-blue-300 dark:focus:border-blue-700 focus:ring-blue-400 dark:focus:ring-blue-600 hover:border-slate-200 dark:hover:border-slate-700 text-slate-800 dark:text-slate-200"
                            }`}
                          />
                          {err && <p className="text-[10px] text-red-600 dark:text-red-400 px-1 pt-0.5">{err}</p>}
                        </td>
                      );
                    })}
                    <td className="px-1 py-1 text-center">
                      <button
                        type="button"
                        aria-label={`Delete row ${ri + 1}`}
                        onClick={() => deleteRow(ri)}
                        className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors focus-visible:opacity-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={addRow} className="flex items-center gap-1.5 text-xs">
          <Plus className="w-3.5 h-3.5" /> Add Row
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setRows([emptyRow()])} className="text-xs text-slate-400 hover:text-slate-600">
          <RotateCcw className="w-3 h-3 mr-1" /> Clear
        </Button>
        <Button size="sm"
          disabled={!allValid || isSubmitting}
          onClick={handleSubmit}
          className={`flex-1 flex items-center justify-center gap-1.5 ${
            allValid ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-500/20"
              : "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
          }`}>
          {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
            : allValid ? <><Upload className="w-4 h-4" /> Submit {filledRows.length} row{filledRows.length !== 1 ? "s" : ""} <ArrowRight className="w-3.5 h-3.5" /></>
            : <><XCircle className="w-4 h-4" /> Fill required fields</>}
        </Button>
      </div>
    </div>
  );
}

type Mode = "form" | "paste" | "sheet";

const MODE_TABS: { key: Mode; label: string; icon: ReactNode }[] = [
  { key: "form",  label: "Form",  icon: <PencilLine className="w-3.5 h-3.5" /> },
  { key: "paste", label: "Paste", icon: <ClipboardPaste className="w-3.5 h-3.5" /> },
  { key: "sheet", label: "Sheet", icon: <Sheet className="w-3.5 h-3.5" /> },
];

export default function SpreadsheetEditor({
  type, onSuccess, children,
}: {
  type: "rooms" | "faculty" | "workloads";
  onSuccess?: () => void;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<Mode>("form");
  const schema = SCHEMA[type];

  const typeLabel: Record<typeof type, string> = {
    rooms: "Room", faculty: "Faculty", workloads: "Workload",
  };

  return (
    <div className="space-y-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-950 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-5 pb-0">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
            Add {typeLabel[type]}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Choose how you&apos;d like to enter data
          </p>
        </div>
        <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-lg gap-0.5">
          {MODE_TABS.map(tab => (
            <button
              type="button"
              key={tab.key}
              onClick={() => setMode(tab.key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                mode === tab.key
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-5 px-3 py-2 rounded-lg bg-blue-50/60 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30">
        <p className="text-[11px] text-blue-700 dark:text-blue-400">
          {mode === "form"  && "Fill the form to add a single entry. Great for quick additions or edits."}
          {mode === "paste" && "Copy cells from Excel or Google Sheets and paste them here directly."}
          {mode === "sheet" && "Type row by row in this live spreadsheet. Tab across cells, Enter to add a new row."}
        </p>
      </div>

      <div className="px-5 pb-5">
        {mode === "form"  && <>{children}</>}
        {mode === "paste" && <PasteMode type={type} schema={schema} onSuccess={onSuccess} />}
        {mode === "sheet" && <SheetMode type={type} schema={schema} onSuccess={onSuccess} />}
      </div>
    </div>
  );
}
