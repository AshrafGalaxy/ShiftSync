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
            aria-label="Solver Console"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-xs p-4 md:p-8"
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 12 }}
                className="bg-card rounded-2xl shadow-xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden border"
            >
                <div className="flex items-center justify-between px-6 py-4 border-b shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="size-9 rounded-lg bg-muted border flex items-center justify-center">
                            <Terminal className="size-4 text-muted-foreground" />
                        </div>
                        <div>
                            <h2 className="text-base font-semibold tracking-tight">Solver Console</h2>
                            <p className="text-xs text-muted-foreground font-mono">Session: {sessionId || "initializing"}</p>
                        </div>
                    </div>
                    {step !== "solving" && (
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" onClick={handleDownloadLogs} className="hidden sm:flex">
                                <Download className="size-4 mr-2" />
                                Export Logs
                            </Button>
                            <Button aria-label="Close solver console" variant="ghost" size="icon" onClick={handleClose}>
                                <X className="size-4" />
                            </Button>
                        </div>
                    )}
                </div>

                <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
                    <div className={`flex-1 flex flex-col bg-zinc-950 p-4 overflow-hidden relative transition-all duration-300 ${step === "solving" ? "w-full" : "w-full md:w-1/2 border-r border-zinc-800"}`}>
                        <div className="flex items-center justify-between mb-2 shrink-0">
                            <span className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">cp-sat stdout</span>
                            {step === "solving" && (
                                <span className="text-[10px] text-emerald-400 font-mono uppercase tracking-wider">running</span>
                            )}
                        </div>

                        <div className="flex-1 overflow-y-auto font-mono text-xs text-zinc-300 space-y-1 pr-2">
                            {logs.map((log, idx) => (
                                <div key={idx} className={`${log.includes("[ERROR]") || log.includes("[VALIDATION]") || log.includes("[FATAL") ? "text-red-400" : log.includes("[SUCCESS]") || log.includes("OPTIMAL") || log.includes("FEASIBLE") ? "text-emerald-400" : log.includes("[STEP") ? "text-zinc-100 font-semibold mt-2" : "text-zinc-400"}`}>
                                    {log}
                                </div>
                            ))}
                            {step === "solving" && (
                                <div className="flex items-center gap-2 mt-2 opacity-60">
                                    <div className="w-1.5 h-3.5 bg-zinc-400 animate-pulse" />
                                </div>
                            )}
                            <div ref={logsEndRef} />
                        </div>
                    </div>

                    <AnimatePresence>
                        {step !== "solving" && step !== "idle" && (
                            <motion.div
                                initial={{ opacity: 0, x: 16 }}
                                animate={{ opacity: 1, x: 0 }}
                                className="flex-1 overflow-y-auto bg-background p-6 flex flex-col"
                            >
                                {step === "success" && (
                                    <div className="flex flex-col items-center justify-center text-center space-y-4 py-8 h-full">
                                        <div className="size-16 bg-muted border rounded-2xl flex items-center justify-center">
                                            <CheckCircle2 className="size-8 text-emerald-600 dark:text-emerald-400" />
                                        </div>
                                        <h3 className="text-xl font-semibold tracking-tight">Timetable Generated</h3>
                                        <p className="text-muted-foreground max-w-sm text-sm">All variables were scheduled with zero hard constraint violations.</p>

                                        <div className="mt-2 p-6 bg-card rounded-xl border shadow-xs w-full max-w-xs flex flex-col items-center gap-3">
                                            <span className="text-xs font-medium text-muted-foreground">Optimality Score</span>
                                            <div className="text-5xl font-medium tracking-tight tabular-nums">
                                                {score !== null ? `${score}/100` : "N/A"}
                                            </div>
                                            {score !== null && (
                                                <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                                                    <div className="h-2 rounded-full bg-primary transition-all duration-700" style={{ width: `${score}%` }} />
                                                </div>
                                            )}
                                        </div>

                                        <Button
                                            size="lg"
                                            onClick={() => { resetState(); if (onSuccess) onSuccess(); }}
                                            className="mt-2"
                                        >
                                            <Play className="size-4 mr-2" />
                                            View Timetable
                                            <ArrowRight className="size-4 ml-2" />
                                        </Button>
                                    </div>
                                )}

                                {step === "warning" && (
                                    <div className="flex flex-col items-center justify-center text-center space-y-4 py-8 h-full">
                                        <div className="size-16 bg-muted border rounded-2xl flex items-center justify-center">
                                            <AlertTriangle className="size-8 text-amber-500" />
                                        </div>
                                        <h3 className="text-xl font-semibold tracking-tight">Generated with Overflow</h3>
                                        <p className="text-muted-foreground max-w-sm text-sm">All faculty and groups were scheduled, but {overflowCount} slot(s) need manual room assignment.</p>

                                        <Button
                                            size="lg"
                                            onClick={() => { resetState(); if (onSuccess) onSuccess(); }}
                                            className="mt-2"
                                        >
                                            <Play className="size-4 mr-2" />
                                            View Timetable
                                            <ArrowRight className="size-4 ml-2" />
                                        </Button>
                                    </div>
                                )}

                                {step === "failed" && (
                                    <div className="flex flex-col space-y-4">
                                        <div className="flex items-center gap-3">
                                            <div className="size-11 bg-destructive/10 rounded-xl flex items-center justify-center shrink-0">
                                                <XCircle className="size-5 text-destructive" />
                                            </div>
                                            <div>
                                                <h3 className="text-lg font-semibold tracking-tight">Generation Failed</h3>
                                                <p className="text-xs text-muted-foreground">Review the blocking issues and conflict core below.</p>
                                            </div>
                                        </div>

                                        {issues.validationErrors.length > 0 && (
                                            <div className="space-y-2">
                                                <h4 className="text-xs font-medium text-destructive">Validation Errors</h4>
                                                {issues.validationErrors.map((err, idx) => (
                                                    <div key={idx} className="p-3 rounded-lg bg-destructive/5 border border-destructive/25 text-xs text-destructive">
                                                        {err}
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {issues.conflictCore.length > 0 && (
                                            <div className="space-y-2">
                                                <h4 className="text-xs font-medium text-muted-foreground">Minimal Conflict Core (IIS)</h4>
                                                {issues.conflictCore.map((item, idx) => (
                                                    <div key={idx} className="p-3 rounded-lg bg-muted/40 border text-xs">
                                                        <span className="font-mono font-medium mr-2">[{item.type}] {item.ref}</span>
                                                        <span className="text-muted-foreground">{item.message}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {issues.critical.map((issue, idx) => (
                                            <div key={idx} className="bg-card rounded-xl border p-4 shadow-xs">
                                                <div className="flex justify-between items-start gap-4">
                                                    <div>
                                                        <div className="flex items-center gap-2 mb-1.5">
                                                            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-destructive/10 text-destructive">{issue.constraint}</span>
                                                            <span className="text-xs text-muted-foreground">{issue.entity}</span>
                                                        </div>
                                                        <p className="text-sm font-medium mb-2">{issue.message}</p>
                                                        <div className="text-xs text-muted-foreground bg-muted/40 border p-2.5 rounded-lg">
                                                            {issue.fix_hint}
                                                        </div>
                                                    </div>
                                                    {issue.tab_hint && (
                                                        <Button
                                                            size="sm"
                                                            className="shrink-0"
                                                            onClick={() => { handleClose(); if (onRoutingRequest) onRoutingRequest(issue.tab_hint); }}
                                                        >
                                                            Fix {issue.tab_hint} <ArrowRight className="size-3.5 ml-1.5" />
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}

                                        {issues.warnings.length > 0 && (
                                            <div className="space-y-2">
                                                <h4 className="text-xs font-medium text-muted-foreground">Warnings</h4>
                                                {issues.warnings.map((w, idx) => (
                                                    <div key={idx} className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-900 dark:text-amber-200">
                                                        <strong>{w.constraint}:</strong> {w.message}
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {issues.critical.length === 0 && issues.warnings.length === 0 && issues.validationErrors.length === 0 && issues.conflictCore.length === 0 && (
                                            <div className="p-4 bg-destructive/5 border border-destructive/25 rounded-xl text-sm space-y-1">
                                                <p className="font-medium text-destructive">No specific constraint breakdown returned</p>
                                                <p className="text-muted-foreground text-xs">Check the engine logs on the left for more details, or export them for analysis.</p>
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
