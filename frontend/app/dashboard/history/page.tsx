"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Trash2, AlertTriangle, Loader2, CalendarDays, ExternalLink, Clock, History, TriangleAlert, ScrollText, Download, CheckCircle2, Star, TrendingUp, TrendingDown, LayoutGrid } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "@/components/ui/card";
import { createClient } from "@/utils/supabase/client";
import { MasterTimetableView } from "@/components/MasterTimetableView";

interface HistoryRecord {
    id: string;
    created_at: string;
    status: string;
    is_active?: boolean;
    error_message?: string | null;
    optimality_score?: number | null;
    matrix_data?: {
        schedule?: unknown[];
        progress_log?: string[];
        optimality_score?: number;
        [key: string]: unknown;
    } | unknown[] | null;
}

export default function HistoryPage() {
    const [history, setHistory] = useState<HistoryRecord[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
    const [isClearingAll, setIsClearingAll] = useState(false);
    const [selectedTimetableId, setSelectedTimetableId] = useState<string | null>(null);
    const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
    const [pendingClearAll, setPendingClearAll] = useState(false);
    const [logsRecord, setLogsRecord] = useState<HistoryRecord | null>(null);
    const [isLoadingLogs, setIsLoadingLogs] = useState(false);
    const [matrixCache, setMatrixCache] = useState<Record<string, HistoryRecord["matrix_data"]>>({});

    const logsEndRef = useRef<HTMLDivElement>(null);
    const router = useRouter();
    const [supabase] = useState(() => createClient());

    const fetchHistory = useCallback(async () => {
        setIsLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            const { data: profile } = await supabase.from("profiles").select("institution_id").eq("id", user.id).maybeSingle();
            if (!profile?.institution_id) return;
            const { data, error } = await supabase
                .from("generated_timetables")
                .select("id, created_at, is_active, status, error_message, optimality_score:matrix_data->optimality_score")
                .eq("institution_id", profile.institution_id)
                .order("created_at", { ascending: false });
            if (error) {
                toast.error(`Failed to load history: ${error.message}`);
                throw error;
            }
            if (data) {
                setHistory(
                    data.map((r) => ({
                        id: r.id as string,
                        created_at: r.created_at as string,
                        is_active: Boolean(r.is_active),
                        status: r.status as string,
                        error_message: (r.error_message as string | null) ?? null,
                        optimality_score: typeof r.optimality_score === "number" ? r.optimality_score : null,
                    }))
                );
            }
        } catch (err) {
            console.error("History fetch error:", err);
        } finally {
            setIsLoading(false);
        }
    }, [supabase]);

    const openLogsModal = async (record: HistoryRecord) => {
        setLogsRecord(record);
        if (matrixCache[record.id] !== undefined) return;
        setIsLoadingLogs(true);
        try {
            const { data, error } = await supabase
                .from("generated_timetables")
                .select("matrix_data")
                .eq("id", record.id)
                .maybeSingle();
            if (error) throw error;
            setMatrixCache((prev) => ({ ...prev, [record.id]: data?.matrix_data ?? null }));
        } catch (err) {
            toast.error("Failed to load logs: " + (err instanceof Error ? err.message : "Unknown error"));
        } finally {
            setIsLoadingLogs(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => { void fetchHistory(); }, 0);
        return () => clearTimeout(timer);
    }, [fetchHistory]);

    // Auto-scroll logs modal to bottom when it opens
    useEffect(() => {
        if (!logsRecord) return;
        const t = setTimeout(() => logsEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        return () => clearTimeout(t);
    }, [logsRecord, matrixCache]);

    const confirmDelete = async () => {
        if (!pendingDeleteId) return;
        const id = pendingDeleteId;
        setPendingDeleteId(null);
        setIsDeletingId(id);
        try {
            const { error } = await supabase.from("generated_timetables").delete().eq("id", id);
            if (error) throw error;
            setHistory(prev => prev.filter(t => t.id !== id));
            toast.success("Record deleted");
        } catch (err: unknown) {
            toast.error("Failed to delete: " + (err instanceof Error ? err.message : "Unknown error"));
        } finally {
            setIsDeletingId(null);
        }
    };

    const confirmClearAll = async () => {
        setIsClearingAll(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Not authenticated");
            const { data: profile } = await supabase.from("profiles").select("institution_id").eq("id", user.id).maybeSingle();
            if (!profile?.institution_id) return;
            const { error } = await supabase.from("generated_timetables").delete().eq("institution_id", profile.institution_id);
            if (error) throw error;
            setHistory([]);
            setMatrixCache({});
            setPendingClearAll(false);
            toast.success("All history cleared");
        } catch (err: unknown) {
            toast.error("Failed to clear history: " + (err instanceof Error ? err.message : "Unknown error"));
        } finally {
            setIsClearingAll(false);
        }
    };

    const getResolvedMatrix = (record: HistoryRecord | null) =>
        record ? (matrixCache[record.id] ?? record.matrix_data ?? null) : null;

    const handleDownloadLogs = (record: HistoryRecord) => {
        const raw = getResolvedMatrix(record);
        const md = Array.isArray(raw) ? undefined : raw;
        const logs: string[] = md?.progress_log || [];
        const score = record.optimality_score ?? md?.optimality_score;
        const text = [
            `ShiftSync Solver Log — ${format(new Date(record.created_at), "MMMM do, yyyy 'at' h:mm a")}`,
            `Status: ${record.status}`,
            score != null ? `Optimality Score: ${score}/100` : "",
            "",
            "=== PROGRESS LOG ===",
            ...logs,
        ].join("\n");
        const blob = new Blob([text], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `shiftsync_log_${record.id.slice(0, 8)}.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 100);
    };

    const getLogs = (record: HistoryRecord | null): string[] => {
        const raw = getResolvedMatrix(record);
        const md = raw && !Array.isArray(raw) ? raw : undefined;
        return md?.progress_log || [];
    };

    const getSlotCount = (record: HistoryRecord | null): number => {
        const raw = getResolvedMatrix(record);
        if (!raw) return 0;
        const arr = Array.isArray(raw) ? raw : (raw?.schedule ?? Object.values(raw ?? {}));
        return Array.isArray(arr) ? arr.length : 0;
    };

    const setAsActive = async (recordId: string) => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Not authenticated");
            const { data: profile } = await supabase.from("profiles").select("institution_id").eq("id", user.id).maybeSingle();
            if (!profile?.institution_id) return;
            const { error } = await supabase.rpc("set_active_timetable", { p_timetable_id: recordId });
            if (error) throw error;
            setHistory(prev => prev.map(r => ({ ...r, is_active: r.id === recordId })));
            sessionStorage.removeItem(`tt_cache_${profile.institution_id}`);
            localStorage.setItem("force_tt_refresh", "1");
            toast.success("Active timetable updated", { description: "Faculty portals and Master Timetable will now show this version." });
        } catch (err: unknown) {
            toast.error("Failed to set active: " + (err instanceof Error ? err.message : "Unknown error"));
        }
    };

    // Analytics derived from history
    const successRecords = history.filter(r => r.status === "success" || r.status === "success_with_overflow");
    const scores = successRecords
        .map(r => r.optimality_score ?? (r.matrix_data && !Array.isArray(r.matrix_data) ? r.matrix_data.optimality_score : undefined))
        .filter((s): s is number => s != null);
    const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    const successRate = history.length ? Math.round((successRecords.length / history.length) * 100) : 0;

    return (
        <div className="space-y-6 animate-in fade-in duration-500">

            {/* ── Delete confirm dialog ── */}
            <Dialog open={!!pendingDeleteId} onOpenChange={(o) => !o && setPendingDeleteId(null)}>
                <DialogContent className="max-w-sm bg-white dark:bg-slate-900">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600"><AlertTriangle className="w-5 h-5" /> Delete Record?</DialogTitle>
                        <DialogDescription>This generation record will be permanently removed. This action cannot be undone.</DialogDescription>
                    </DialogHeader>
                    <div className="flex gap-3 mt-4">
                        <Button variant="outline" className="flex-1" onClick={() => setPendingDeleteId(null)}>Cancel</Button>
                        <Button variant="destructive" className="flex-1" onClick={confirmDelete}>Delete</Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ── Clear all confirm dialog ── */}
            <Dialog open={pendingClearAll} onOpenChange={(o) => !o && setPendingClearAll(false)}>
                <DialogContent className="max-w-sm bg-white dark:bg-slate-900">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600"><AlertTriangle className="w-5 h-5" /> Clear All History?</DialogTitle>
                        <DialogDescription>Every timetable generation record will be permanently deleted. This cannot be undone.</DialogDescription>
                    </DialogHeader>
                    <div className="flex gap-3 mt-4">
                        <Button variant="outline" className="flex-1" onClick={() => setPendingClearAll(false)}>Cancel</Button>
                        <Button variant="destructive" className="flex-1" onClick={confirmClearAll}>
                            {isClearingAll ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                            Clear All
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ── Solver Logs Modal ── */}
            <Dialog open={!!logsRecord} onOpenChange={(o) => !o && setLogsRecord(null)}>
                <DialogContent className="max-w-3xl w-full h-[80vh] flex flex-col p-0 overflow-hidden bg-slate-950 border border-slate-800">
                    <DialogHeader className="sr-only">
                        <DialogTitle>Solver Log Archive</DialogTitle>
                    </DialogHeader>
                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-3.5 bg-slate-900 border-b border-slate-800 shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="flex gap-1.5">
                                <div className="w-3 h-3 rounded-full bg-red-500/80" />
                                <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                                <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
                            </div>
                            <div>
                                <p className="text-xs font-mono text-slate-400 uppercase tracking-wider">Solver Log Archive</p>
                                {logsRecord && (
                                    <p className="text-[10px] text-slate-600 font-mono mt-0.5">
                                        {format(new Date(logsRecord.created_at), "MMM do, yyyy · h:mm a")}
                                        {logsRecord.matrix_data && !Array.isArray(logsRecord.matrix_data) && logsRecord.matrix_data.optimality_score != null &&
                                            ` · Score ${logsRecord.matrix_data.optimality_score}/100`}
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {logsRecord && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600 bg-transparent"
                                    onClick={() => handleDownloadLogs(logsRecord)}
                                >
                                    <Download className="w-3 h-3 mr-1.5" />
                                    Download .txt
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Log lines */}
                    <div className="flex-1 overflow-y-auto p-5 font-mono text-xs space-y-1 custom-scrollbar">
                        {isLoadingLogs ? (
                            <div className="flex items-center justify-center h-full text-slate-400 gap-2">
                                <Loader2 className="w-5 h-5 animate-spin text-violet-500" />
                                Loading solver logs...
                            </div>
                        ) : logsRecord && getLogs(logsRecord).length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-slate-600 gap-3">
                                <ScrollText className="w-10 h-10 opacity-40" />
                                <p className="text-sm">No logs stored for this run.</p>
                                <p className="text-[10px] text-slate-700">Logs are saved from the next generation onwards.</p>
                            </div>
                        ) : (
                            getLogs(logsRecord).map((line: string, i: number) => (
                                <div key={i} className={`leading-relaxed ${
                                    line.includes("[ERROR]") || line.includes("FATAL") || line.includes("INFEASIBLE")
                                        ? "text-red-400"
                                        : line.includes("[SUCCESS]") || line.includes("OPTIMAL") || line.includes("FEASIBLE")
                                            ? "text-emerald-400"
                                            : line.includes("[STEP")
                                                ? "text-violet-400 font-semibold mt-2"
                                                : "text-slate-400"
                                }`}>
                                    <span className="text-slate-700 select-none mr-2">{String(i + 1).padStart(3, "0")}</span>
                                    {line}
                                </div>
                            ))
                        )}
                        <div ref={logsEndRef} />
                    </div>
                </DialogContent>
            </Dialog>

            {/* Analytics Banner */}
            {history.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                        { label: "Total Runs", value: history.length, icon: History, color: "text-violet-500", bg: "bg-violet-50 dark:bg-violet-500/10" },
                        { label: "Successful", value: successRecords.length, icon: CheckCircle2, color: "text-emerald-500", bg: "bg-emerald-50 dark:bg-emerald-500/10" },
                        { label: "Success Rate", value: `${successRate}%`, icon: TrendingUp, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-500/10" },
                        { label: "Avg Score", value: avgScore != null ? `${avgScore}/100` : "—", icon: Star, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-500/10" },
                    ].map(stat => (
                        <div key={stat.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-lg ${stat.bg} flex items-center justify-center shrink-0`}>
                                <stat.icon className={`w-4 h-4 ${stat.color}`} />
                            </div>
                            <div>
                                <p className="text-xl font-bold text-slate-900 dark:text-slate-50">{stat.value}</p>
                                <p className="text-[11px] text-slate-500">{stat.label}</p>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ── Score Trend Sparkline ── */}
            {scores.length >= 2 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4">
                    <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
                            Score Trend (last {Math.min(scores.length, 10)} runs)
                        </p>
                        <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${
                            (scores[0] ?? 0) >= (scores[1] ?? 0)
                                ? "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10"
                                : "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10"
                        }`}>
                            {(scores[0] ?? 0) >= (scores[1] ?? 0)
                                ? <TrendingUp className="w-3 h-3" />
                                : <TrendingDown className="w-3 h-3" />}
                            Latest: {scores[0]}/100
                        </span>
                    </div>
                    <div className="flex items-end gap-1.5 h-12 relative">
                        {[...scores].reverse().slice(-10).map((s, i, arr) => {
                            const pct = Math.max(6, Math.round((s / 100) * 100));
                            const isLatest = i === arr.length - 1;
                            const barColor = s >= 90 ? "bg-emerald-500" : s >= 70 ? "bg-amber-500" : "bg-red-500";
                            return (
                                <div
                                    key={i}
                                    tabIndex={0}
                                    role="img"
                                    aria-label={`Run ${i + 1}: score ${s} out of 100`}
                                    className="flex-1 flex flex-col items-end group relative h-full justify-end focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-sm"
                                >
                                    <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-[9px] font-bold text-slate-500 opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity whitespace-nowrap z-10">
                                        {s}/100
                                    </div>
                                    <div
                                        className={`w-full rounded-sm transition-all ${barColor} ${isLatest ? "ring-2 ring-offset-1 ring-violet-400 dark:ring-offset-slate-900" : "opacity-60 hover:opacity-100"}`}
                                        style={{ height: `${pct}%` }}
                                    />
                                </div>
                            );
                        })}
                    </div>
                    <div className="flex justify-between mt-1.5">
                        <span className="text-[9px] text-slate-400">Oldest</span>
                        <span className="text-[9px] text-slate-400">Latest</span>
                    </div>
                </div>
            )}

            {/* Header actions */}
            <div className="flex justify-end">
                {history.length > 0 && (
                    <Button variant="destructive" size="sm" onClick={() => setPendingClearAll(true)} disabled={isClearingAll}>
                        {isClearingAll ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <AlertTriangle className="w-4 h-4 mr-2" />}
                        Clear All History
                    </Button>
                )}
            </div>

            <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <CardHeader className="border-b border-slate-100 dark:border-slate-800/50">
                    <CardTitle className="flex items-center gap-2 text-lg">
                        <Clock className="w-5 h-5 text-violet-600" />
                        Timeline Records
                    </CardTitle>
                    <CardDescription>All algorithmic matrix solutions sorted by newest first. Logs are persisted for every run.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? (
                        <div className="p-12 text-center text-slate-500">
                            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 opacity-50 text-violet-600" />
                            Loading your timeline...
                        </div>
                    ) : history.length === 0 ? (
                        <div className="p-12 text-center">
                            <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
                                <History className="w-8 h-8 text-slate-400" />
                            </div>
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">No Generations Yet</h3>
                            <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">You haven&apos;t run the AI Solver yet. Go to the Overview tab to trigger a generation.</p>
                            <Button className="mt-6 bg-violet-600 hover:bg-violet-700" onClick={() => router.push('/dashboard')}>
                                Go to Overview
                            </Button>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {history.map((record, index) => {
                                const logs = getLogs(record);
                                const score = record.optimality_score ?? (record.matrix_data && !Array.isArray(record.matrix_data) ? record.matrix_data.optimality_score : undefined);
                                const successVersionNumber = history
                                    .slice(index)
                                    .filter(r => r.status !== "failed").length;
                                return (
                                    <div key={record.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                                        <div className="flex items-start sm:items-center gap-4 w-full">
                                            <div className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 mt-1 sm:mt-0 ${
                                                record.status === "failed"
                                                    ? "bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-800"
                                                    : record.status === "success_with_overflow"
                                                        ? "bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-700"
                                                        : "bg-violet-50 dark:bg-violet-900/20 border-violet-100 dark:border-violet-800"
                                            }`}>
                                                {record.status === "failed" ? (
                                                    <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
                                                ) : record.status === "success_with_overflow" ? (
                                                    <TriangleAlert className="w-4 h-4 text-amber-500" />
                                                ) : (
                                                    <CalendarDays className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                                                )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <h4 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap text-sm">
                                                    {record.status === "failed" ? "Generation Failed" : `Timetable Version ${successVersionNumber}`}
                                                    {record.status === "failed" && (
                                                        <span className="px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">Error</span>
                                                    )}
                                                    {record.status === "success_with_overflow" && (
                                                        <span className="px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 flex items-center gap-1">
                                                            <TriangleAlert className="w-3 h-3" /> Overflow
                                                        </span>
                                                    )}
                                                    {record.is_active && record.status !== "failed" && (
                                                        <span className="px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">Active</span>
                                                    )}
                                                    {score != null && (
                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                                            score >= 90 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                                                            : score >= 70 ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                                                            : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                                                        }`}>Score {score}/100</span>
                                                    )}
                                                    {getSlotCount(record) > 0 && (
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center gap-1">
                                                            <LayoutGrid className="w-2.5 h-2.5" />{getSlotCount(record)} slots
                                                        </span>
                                                    )}
                                                </h4>
                                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                    {format(new Date(record.created_at), "MMMM do, yyyy 'at' h:mm a")}
                                                    {logs.length > 0 && (
                                                        <span className="ml-2 text-slate-400 dark:text-slate-600">· {logs.length} log lines</span>
                                                    )}
                                                </p>
                                                {record.status === "failed" && record.error_message && (
                                                    <div className="mt-2 text-xs font-mono text-red-600 dark:text-red-400 bg-red-50/50 dark:bg-red-900/10 p-2.5 rounded-lg border border-red-100 dark:border-red-900/30 overflow-x-auto whitespace-pre-wrap max-h-24 overflow-y-auto">
                                                        {record.error_message}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0 justify-end flex-wrap">
                                            {/* Set as Active — only for successful non-active records */}
                                            {record.status !== "failed" && !record.is_active && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="text-xs border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                                    onClick={() => setAsActive(record.id)}
                                                >
                                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                                                    Set Active
                                                </Button>
                                            )}
                                            {/* View Logs button — always visible */}
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="text-xs border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 hover:border-violet-300 dark:hover:border-violet-700"
                                                onClick={() => { void openLogsModal(record); }}
                                            >
                                                <ScrollText className="w-3.5 h-3.5 mr-1.5" />
                                                View Logs
                                            </Button>
                                            {/* View timetable — only for non-failed */}
                                            {record.status !== "failed" && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="text-xs border-slate-200 dark:border-slate-700"
                                                    onClick={() => setSelectedTimetableId(record.id)}
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                                                    View
                                                </Button>
                                            )}
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                                onClick={() => setPendingDeleteId(record.id)}
                                                disabled={isDeletingId === record.id}
                                            >
                                                {isDeletingId === record.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Historical Timetable Modal */}
            <Dialog open={!!selectedTimetableId} onOpenChange={(open) => !open && setSelectedTimetableId(null)}>
                <DialogContent className="max-w-[95vw] w-full h-[95vh] flex flex-col p-6 overflow-hidden bg-slate-50 dark:bg-slate-950">
                    <DialogHeader className="shrink-0 mb-4">
                        <DialogTitle className="text-xl font-bold flex items-center gap-2">
                            <History className="w-5 h-5 text-violet-600" />
                            Historical Timetable Preview
                        </DialogTitle>
                        <DialogDescription>Viewing an archived generation — export or print this version.</DialogDescription>
                    </DialogHeader>
                    <div className="flex-1 w-full min-h-0 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-y-auto">
                        <div className="p-4 h-full">
                            {selectedTimetableId && (
                                <MasterTimetableView targetIdProp={selectedTimetableId} hideFullscreen={true} />
                            )}
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

        </div>
    );
}
