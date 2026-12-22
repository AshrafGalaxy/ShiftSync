"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, XCircle, AlertTriangle, Play, Download, Terminal, X, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Issue {
    constraint: string;
    entity: string;
    message: string;
    fix_hint: string;
    tab_hint: string;
}

interface CoreItem {
    type: string;
    ref: string;
    message: string;
}

interface SolverConsoleModalProps {
    isOpen: boolean;
    onClose: () => void;
    payload: Record<string, unknown> | null;
    onRoutingRequest?: (tab: string) => void;
    onSuccess?: () => void;
    onLogsComplete?: (logs: string[], score: number | null) => void;
    onLiveLog?: (line: string) => void;
}

export default function SolverConsoleModal({
    isOpen,
    onClose,
    payload,
    onRoutingRequest,
    onSuccess,
    onLogsComplete,
    onLiveLog,
}: SolverConsoleModalProps) {
    const [step, setStep] = useState<"idle" | "solving" | "success" | "warning" | "failed">("idle");
    const [logs, setLogs] = useState<string[]>([]);
    const [score, setScore] = useState<number | null>(null);
    const [overflowCount, setOverflowCount] = useState<number>(0);
    const [sessionId, setSessionId] = useState<string>("");
    const [issues, setIssues] = useState<{
        critical: Issue[];
        warnings: Issue[];
        validationErrors: string[];
        conflictCore: CoreItem[];
    }>({ critical: [], warnings: [], validationErrors: [], conflictCore: [] });

    const logsEndRef = useRef<HTMLDivElement>(null);
    const abortRef = useRef<AbortController | null>(null);
    const runActiveRef = useRef(false);
    const startedForOpenRef = useRef(false);
    const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

    const clearPendingTimers = useCallback(() => {
        timersRef.current.forEach(t => clearTimeout(t));
        timersRef.current = [];
    }, []);

    const resetState = useCallback(() => {
        abortRef.current?.abort();
        abortRef.current = null;
        runActiveRef.current = false;
        startedForOpenRef.current = false;
        clearPendingTimers();
        setStep("idle");
        setLogs([]);
        setScore(null);
        setOverflowCount(0);
        setIssues({ critical: [], warnings: [], validationErrors: [], conflictCore: [] });
    }, [clearPendingTimers]);

    const handleClose = useCallback(() => {
        resetState();
        onClose();
    }, [resetState, onClose]);

    const sleep = useCallback((ms: number): Promise<void> => {
        return new Promise((resolve) => {
            const t = setTimeout(() => {
                timersRef.current = timersRef.current.filter(x => x !== t);
                resolve();
            }, ms);
            timersRef.current.push(t);
        });
    }, []);

    const streamLogs = useCallback(async (incomingLogs: string[], isFailure: boolean, optScore: number | null) => {
        const baseDelay = isFailure ? 140 : (optScore !== null && optScore < 80 ? 100 : 40);
        for (let i = 0; i < incomingLogs.length; i++) {
            if (!runActiveRef.current) return;
            await sleep(baseDelay);
            if (!runActiveRef.current) return;
            setLogs(prev => [...prev, incomingLogs[i]]);
            if (onLiveLog) onLiveLog(incomingLogs[i]);
        }
        await sleep(250);
    }, [onLiveLog, sleep]);

    const runGeneration = useCallback(async () => {
        if (!payload) {
            setLogs(["[ERROR] Cannot generate: solver payload is empty. Ensure rooms, faculty, and workloads are configured."]);
            setIssues({
                critical: [{
                    constraint: "Missing Payload",
                    entity: "Data Manager",
                    message: "No active rooms, faculty, or workloads were loaded for generation.",
                    fix_hint: "Add active rooms, faculty, and workloads, then retry.",
                    tab_hint: "faculty",
                }],
                warnings: [],
                validationErrors: [],
                conflictCore: [],
            });
            setStep("failed");
            return;
        }

        runActiveRef.current = true;
        const controller = new AbortController();
        abortRef.current = controller;

        setSessionId(Date.now().toString(16));
        setStep("solving");
        setLogs(["[SYSTEM] Initializing AI Engine...", "[SYSTEM] Validating Master Workloads..."]);

        try {
            const response = await fetch("/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });

            const data = await response.json().catch(() => ({}));
            if (!runActiveRef.current) return;

            if (!response.ok) {
                const diag = data.diagnosis || {};
                const validationErrors: string[] = Array.isArray(data.validation_errors) ? data.validation_errors : [];
                const conflictCore: CoreItem[] = Array.isArray(diag.conflict_core) ? diag.conflict_core : [];
                setIssues({
                    critical: Array.isArray(diag.critical) ? diag.critical : [],
                    warnings: Array.isArray(diag.warnings) ? diag.warnings : [],
                    validationErrors,
                    conflictCore,
                });

                const errLogs: string[] = Array.isArray(data.progress_log) && data.progress_log.length > 0
                    ? data.progress_log
                    : validationErrors.length > 0
                        ? validationErrors.map(e => `[VALIDATION] ${e}`)
                        : [data.message || data.error || "[ERROR] Engine encountered fatal constraints."];

                await streamLogs(errLogs, true, null);
                if (runActiveRef.current) setStep("failed");
                return;
            }

            const optScore: number | null = typeof data.optimality_score === "number" ? data.optimality_score : null;
            const targetStep = data.status === "success_with_overflow" ? "warning" : "success";
            setScore(optScore);
            setOverflowCount(data.overflow_count ?? 0);

            await streamLogs(data.progress_log || ["[SUCCESS] Timetable generated."], false, optScore);
            if (!runActiveRef.current) return;

            setStep(targetStep);
            if (onLogsComplete) onLogsComplete(data.progress_log || [], optScore);
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === "AbortError") return;
            if (!runActiveRef.current) return;
            setLogs(prev => [...prev, `[FATAL ERROR] ${err instanceof Error ? err.message : "Unknown error"}`]);
            setStep("failed");
        }
    }, [onLogsComplete, payload, streamLogs]);

    useEffect(() => {
        if (logsEndRef.current) {
            logsEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [logs]);

    useEffect(() => {
        if (!isOpen) {
            resetState();
            return;
        }
        if (!startedForOpenRef.current && step === "idle") {
            startedForOpenRef.current = true;
            const t = setTimeout(() => { void runGeneration(); }, 0);
            timersRef.current.push(t);
        }
    }, [isOpen, resetState, runGeneration, step]);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && step !== "solving") {
                handleClose();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isOpen, step, handleClose]);

    useEffect(() => () => {
        abortRef.current?.abort();
        runActiveRef.current = false;
        clearPendingTimers();
    }, [clearPendingTimers]);

    const handleDownloadLogs = () => {
        const text = logs.join("\n") + "\n\n=== DIAGNOSIS ===\n" + JSON.stringify(issues, null, 2);
        const blob = new Blob([text], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `shiftsync_solver_logs_${Date.now()}.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    if (!isOpen) return null;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="AI Solver Console"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/80 backdrop-blur-sm p-4 md:p-8"
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800"
            >
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-violet-100 dark:bg-violet-900/50 flex items-center justify-center">
                            <Terminal className="w-5 h-5 text-violet-600 dark:text-violet-400" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">AI Solver Console</h2>
                            <p className="text-xs text-slate-500 font-mono">Session ID: {sessionId || "initializing"}</p>
                        </div>
                    </div>
                    {step !== "solving" && (
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" onClick={handleDownloadLogs} className="hidden sm:flex">
                                <Download className="w-4 h-4 mr-2" />
                                Export Logs
                            </Button>
                            <Button aria-label="Close solver console" variant="ghost" size="icon" onClick={handleClose} className="rounded-full">
                                <X className="w-5 h-5 text-slate-500" />
                            </Button>
                        </div>
                    )}
                </div>

                <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
                    <div className={`flex-1 flex flex-col bg-slate-950 p-4 overflow-hidden relative transition-all duration-500 ${step === "solving" ? "w-full" : "w-full md:w-1/2 border-r border-slate-800"}`}>
                        <div className="flex items-center justify-between mb-2 shrink-0">
                            <div className="flex gap-1.5">
                                <div className="w-3 h-3 rounded-full bg-red-500/80" />
                                <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                                <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
                            </div>
                            <span className="text-[10px] text-slate-600 font-mono uppercase tracking-wider">cp-sat stdout</span>
                        </div>

                        <div className="flex-1 overflow-y-auto font-mono text-xs sm:text-sm text-slate-300 space-y-1.5 pr-2 custom-scrollbar">
                            {logs.map((log, idx) => (
                                <div key={idx} className={`${log.includes("[ERROR]") || log.includes("[VALIDATION]") || log.includes("[FATAL") ? "text-red-400" : log.includes("[SUCCESS]") || log.includes("OPTIMAL") || log.includes("FEASIBLE") ? "text-emerald-400" : log.includes("[STEP") ? "text-violet-400 font-bold mt-3" : "opacity-80"}`}>
                                    {log}
                                </div>
                            ))}
                            {step === "solving" && (
                                <div className="flex items-center gap-2 mt-2 opacity-50">
                                    <div className="w-1.5 h-4 bg-emerald-400 animate-pulse" />
                                </div>
                            )}
                            <div ref={logsEndRef} />
                        </div>
                    </div>

                    <AnimatePresence>
                        {step !== "solving" && step !== "idle" && (
                            <motion.div
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-900/20 p-6 flex flex-col custom-scrollbar"
                            >
                                {step === "success" && (
                                    <div className="flex flex-col items-center justify-center text-center space-y-4 py-8 h-full">
                                        <div className="w-24 h-24 bg-emerald-100 dark:bg-emerald-900/30 rounded-full flex items-center justify-center">
                                            <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400" />
                                        </div>
                                        <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Timetable Generated</h3>
                                        <p className="text-slate-500 max-w-md text-sm">All variables were scheduled with zero hard constraint violations.</p>

                                        <div className="mt-4 p-6 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 w-full max-w-xs flex flex-col items-center gap-3">
                                            <span className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Optimality Score</span>
                                            <div className="text-6xl font-black text-emerald-600 dark:text-emerald-400">
                                                {score !== null ? `${score}/100` : "N/A"}
                                            </div>
                                            {score !== null && (
                                                <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2">
                                                    <div className="h-2 rounded-full bg-emerald-500 transition-all duration-1000" style={{ width: `${score}%` }} />
                                                </div>
                                            )}
                                        </div>

                                        <Button
                                            onClick={() => { resetState(); if (onSuccess) onSuccess(); }}
                                            className="mt-4 h-12 px-8 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-lg shadow-emerald-500/25 text-base flex items-center gap-2"
                                        >
                                            <Play className="w-4 h-4 fill-white" />
                                            View Timetable
                                            <ArrowRight className="w-4 h-4" />
                                        </Button>
                                    </div>
                                )}

                                {step === "warning" && (
                                    <div className="flex flex-col items-center justify-center text-center space-y-4 py-8 h-full">
                                        <div className="w-24 h-24 bg-amber-100 dark:bg-amber-900/30 rounded-full flex items-center justify-center">
                                            <AlertTriangle className="w-12 h-12 text-amber-600 dark:text-amber-400" />
                                        </div>
                                        <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Generated with Overflow</h3>
                                        <p className="text-slate-500 max-w-md text-sm">All faculty and groups were scheduled, but {overflowCount} slot(s) need manual room assignment.</p>

                                        <Button
                                            onClick={() => { resetState(); if (onSuccess) onSuccess(); }}
                                            className="mt-4 h-12 px-8 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-lg text-base flex items-center gap-2"
                                        >
                                            <Play className="w-4 h-4 fill-white" />
                                            View Timetable
                                            <ArrowRight className="w-4 h-4" />
                                        </Button>
                                    </div>
                                )}

                                {step === "failed" && (
                                    <div className="flex flex-col space-y-4">
                                        <div className="flex items-center gap-4">
                                            <div className="w-14 h-14 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center shrink-0">
                                                <XCircle className="w-7 h-7 text-red-600 dark:text-red-400" />
                                            </div>
                                            <div>
                                                <h3 className="text-xl font-bold text-slate-900 dark:text-white">Generation Failed</h3>
                                                <p className="text-sm text-slate-500">Review the blocking issues and conflict core below.</p>
                                            </div>
                                        </div>

                                        {issues.validationErrors.length > 0 && (
                                            <div className="space-y-2">
                                                <h4 className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">Validation Errors</h4>
                                                {issues.validationErrors.map((err, idx) => (
                                                    <div key={idx} className="p-3 rounded-lg bg-red-50 dark:bg-red-900/15 border border-red-200 dark:border-red-800/40 text-xs text-red-800 dark:text-red-300">
                                                        {err}
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {issues.conflictCore.length > 0 && (
                                            <div className="space-y-2">
                                                <h4 className="text-xs font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">Minimal Conflict Core (IIS)</h4>
                                                {issues.conflictCore.map((item, idx) => (
                                                    <div key={idx} className="p-3 rounded-lg bg-violet-50 dark:bg-violet-900/15 border border-violet-200 dark:border-violet-800/40 text-xs">
                                                        <span className="font-mono font-bold text-violet-700 dark:text-violet-300 mr-2">[{item.type}] {item.ref}</span>
                                                        <span className="text-slate-700 dark:text-slate-300">{item.message}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {issues.critical.map((issue, idx) => (
                                            <div key={idx} className="bg-white dark:bg-slate-800 border-l-4 border-l-red-500 rounded-r-xl rounded-l-sm shadow-sm p-4 border-y border-r border-slate-100 dark:border-slate-700">
                                                <div className="flex justify-between items-start gap-4">
                                                    <div>
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 uppercase tracking-wider">{issue.constraint}</span>
                                                            <span className="text-xs font-semibold text-slate-500">{issue.entity}</span>
                                                        </div>
                                                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">{issue.message}</p>
                                                        <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 p-2.5 rounded-lg">
                                                            {issue.fix_hint}
                                                        </div>
                                                    </div>
                                                    {issue.tab_hint && (
                                                        <Button
                                                            variant="default"
                                                            size="sm"
                                                            className="shrink-0 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                                                            onClick={() => { handleClose(); if (onRoutingRequest) onRoutingRequest(issue.tab_hint); }}
                                                        >
                                                            Fix {issue.tab_hint} <ArrowRight className="w-4 h-4 ml-2" />
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}

                                        {issues.warnings.length > 0 && (
                                            <div className="space-y-2">
                                                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Warnings</h4>
                                                {issues.warnings.map((w, idx) => (
                                                    <div key={idx} className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-800 dark:text-amber-200">
                                                        <strong>{w.constraint}:</strong> {w.message}
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {issues.critical.length === 0 && issues.warnings.length === 0 && issues.validationErrors.length === 0 && issues.conflictCore.length === 0 && (
                                            <div className="p-4 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/40 rounded-xl text-sm space-y-2">
                                                <p className="font-semibold text-red-700 dark:text-red-300">No specific constraint breakdown returned</p>
                                                <p className="text-red-600 dark:text-red-400 text-xs">Check the engine logs on the left for more details, or download them for analysis.</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </motion.div>
        </div>
    );
}
