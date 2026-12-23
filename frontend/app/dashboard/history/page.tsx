"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  Trash2,
  AlertTriangle,
  Loader2,
  CalendarDays,
  ExternalLink,
  Clock,
  History,
  TriangleAlert,
  ScrollText,
  Download,
  CheckCircle2,
  Star,
  TrendingUp,
  TrendingDown,
  LayoutGrid,
} from "lucide-react";
import { Bar, BarChart, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { createClient } from "@/utils/supabase/client";
import { MasterTimetableView } from "@/components/MasterTimetableView";

interface HistoryRecord {
  id: string;
  created_at: string;
  status: string;
  is_active?: boolean;
  error_message?: string | null;
  optimality_score?: number | null;
  matrix_data?:
    | {
        schedule?: unknown[];
        progress_log?: string[];
        optimality_score?: number;
        [key: string]: unknown;
      }
    | unknown[]
    | null;
}

const scoreChartConfig = {
  score: {
    label: "Optimality Score",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("institution_id")
        .eq("id", user.id)
        .maybeSingle();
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
    const timer = setTimeout(() => {
      void fetchHistory();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchHistory]);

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
      setHistory((prev) => prev.filter((t) => t.id !== id));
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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");
      const { data: profile } = await supabase
        .from("profiles")
        .select("institution_id")
        .eq("id", user.id)
        .maybeSingle();
      if (!profile?.institution_id) return;
      const { error } = await supabase
        .from("generated_timetables")
        .delete()
        .eq("institution_id", profile.institution_id);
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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");
      const { data: profile } = await supabase
        .from("profiles")
        .select("institution_id")
        .eq("id", user.id)
        .maybeSingle();
      if (!profile?.institution_id) return;
      const { error } = await supabase.rpc("set_active_timetable", { p_timetable_id: recordId });
      if (error) throw error;
      setHistory((prev) => prev.map((r) => ({ ...r, is_active: r.id === recordId })));
      sessionStorage.removeItem(`tt_cache_${profile.institution_id}`);
      localStorage.setItem("force_tt_refresh", "1");
      toast.success("Active timetable updated", {
        description: "Faculty portals and Master Timetable will now show this version.",
      });
    } catch (err: unknown) {
      toast.error("Failed to set active: " + (err instanceof Error ? err.message : "Unknown error"));
    }
  };

  const successRecords = history.filter(
    (r) => r.status === "success" || r.status === "success_with_overflow"
  );
  const scores = successRecords
    .map(
      (r) =>
        r.optimality_score ??
        (r.matrix_data && !Array.isArray(r.matrix_data) ? r.matrix_data.optimality_score : undefined)
    )
    .filter((s): s is number => s != null);
  const avgScore = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;
  const successRate = history.length ? Math.round((successRecords.length / history.length) * 100) : 0;

  const chartData = [...scores]
    .reverse()
    .slice(-10)
    .map((score, i) => ({ run: `R${i + 1}`, score }));

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Generation History</h1>
          <p className="text-muted-foreground mt-0.5 text-sm">
            Review past timetable runs, inspect solver logs, and switch active versions.
          </p>
        </div>
        {history.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
            onClick={() => setPendingClearAll(true)}
            disabled={isClearingAll}
          >
            {isClearingAll ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Trash2 className="mr-2 size-4" />
            )}
            Clear All History
          </Button>
        )}
      </div>

      {/* Delete confirm dialog */}
      <AlertDialog open={!!pendingDeleteId} onOpenChange={(o) => !o && setPendingDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="text-destructive size-5" />
              Delete Record?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This generation record will be permanently removed. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDelete()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Clear all confirm dialog */}
      <AlertDialog open={pendingClearAll} onOpenChange={(o) => !o && setPendingClearAll(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="text-destructive size-5" />
              Clear All History?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Every timetable generation record will be permanently deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClearingAll}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isClearingAll}
              onClick={(e) => {
                e.preventDefault();
                void confirmClearAll();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isClearingAll && <Loader2 className="mr-2 size-4 animate-spin" />}
              Clear All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Solver Logs Modal */}
      <Dialog open={!!logsRecord} onOpenChange={(o) => !o && setLogsRecord(null)}>
        <DialogContent className="flex h-[80vh] w-full max-w-3xl flex-col overflow-hidden border-zinc-800 bg-zinc-950 p-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Solver Log Archive</DialogTitle>
          </DialogHeader>
          <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-900 px-5 py-3.5">
            <div>
              <p className="font-mono text-xs tracking-wider text-zinc-300 uppercase">
                Solver Log Archive
              </p>
              {logsRecord && (
                <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                  {format(new Date(logsRecord.created_at), "MMM do, yyyy · h:mm a")}
                  {logsRecord.matrix_data &&
                    !Array.isArray(logsRecord.matrix_data) &&
                    logsRecord.matrix_data.optimality_score != null &&
                    ` · Score ${logsRecord.matrix_data.optimality_score}/100`}
                </p>
              )}
            </div>
            {logsRecord && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 border-zinc-700 bg-transparent text-xs text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
                onClick={() => handleDownloadLogs(logsRecord)}
              >
                <Download className="mr-1.5 size-3.5" />
                Download .txt
              </Button>
            )}
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto p-5 font-mono text-xs">
            {isLoadingLogs ? (
              <div className="flex h-full items-center justify-center gap-2 text-zinc-400">
                <Loader2 className="size-4 animate-spin" />
                Loading solver logs...
              </div>
            ) : logsRecord && getLogs(logsRecord).length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-zinc-500">
                <ScrollText className="size-8 opacity-40" />
                <p className="text-sm">No logs stored for this run.</p>
              </div>
            ) : (
              getLogs(logsRecord).map((line: string, i: number) => (
                <div
                  key={i}
                  className={`leading-relaxed ${
                    line.includes("[ERROR]") || line.includes("FATAL") || line.includes("INFEASIBLE")
                      ? "text-red-400"
                      : line.includes("[SUCCESS]") || line.includes("OPTIMAL") || line.includes("FEASIBLE")
                        ? "text-emerald-400"
                        : line.includes("[STEP")
                          ? "mt-2 font-medium text-zinc-200"
                          : "text-zinc-400"
                  }`}
                >
                  <span className="mr-2 select-none text-zinc-600">
                    {String(i + 1).padStart(3, "0")}
                  </span>
                  {line}
                </div>
              ))
            )}
            <div ref={logsEndRef} />
          </div>
        </DialogContent>
      </Dialog>

      {/* KPI Row */}
      {history.length > 0 && (
        <div className="*:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:shadow-xs sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Total Runs", value: history.length, icon: History },
            { label: "Successful", value: successRecords.length, icon: CheckCircle2 },
            { label: "Success Rate", value: `${successRate}%`, icon: TrendingUp },
            { label: "Avg Score", value: avgScore != null ? `${avgScore}/100` : "—", icon: Star },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <Card key={stat.label} className="gap-2 py-5">
                <CardHeader className="gap-2 pb-0">
                  <div className="bg-muted text-muted-foreground flex size-7 items-center justify-center rounded-lg border">
                    <Icon className="size-4" />
                  </div>
                  <CardDescription>{stat.label}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl leading-none font-medium tracking-tight tabular-nums">
                    {stat.value}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Score Trend Chart (Recharts) */}
      {chartData.length >= 2 && (
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">Score Trend</CardTitle>
              <CardDescription>
                Optimality scores across the last {chartData.length} successful runs
              </CardDescription>
            </div>
            <Badge
              variant={(scores[0] ?? 0) >= (scores[1] ?? 0) ? "secondary" : "destructive"}
              className="gap-1 tabular-nums"
            >
              {(scores[0] ?? 0) >= (scores[1] ?? 0) ? (
                <TrendingUp className="size-3" />
              ) : (
                <TrendingDown className="size-3" />
              )}
              Latest: {scores[0]}/100
            </Badge>
          </CardHeader>
          <CardContent>
            <ChartContainer config={scoreChartConfig} className="h-[180px] w-full">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <XAxis dataKey="run" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} fontSize={12} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="score" fill="var(--color-score)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      )}

      {/* Timeline Records */}
      <Card className="shadow-xs">
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
            <Clock className="text-muted-foreground size-4" />
            Timeline Records
          </CardTitle>
          <CardDescription>
            All algorithmic matrix solutions sorted by newest first. Logs are persisted for every run.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="text-muted-foreground flex flex-col items-center justify-center gap-2 p-12 text-sm">
              <Loader2 className="size-6 animate-spin opacity-60" />
              <span>Loading timeline...</span>
            </div>
          ) : history.length === 0 ? (
            <div className="p-12 text-center">
              <div className="bg-muted mx-auto mb-4 flex size-12 items-center justify-center rounded-xl border">
                <History className="text-muted-foreground size-6" />
              </div>
              <h3 className="text-base font-semibold">No Generations Yet</h3>
              <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm">
                You haven&apos;t run the solver yet. Go to the Overview page to trigger a generation.
              </p>
              <Button className="mt-5" onClick={() => router.push("/dashboard")}>
                Go to Overview
              </Button>
            </div>
          ) : (
            <div className="divide-y">
              {history.map((record, index) => {
                const logs = getLogs(record);
                const score =
                  record.optimality_score ??
                  (record.matrix_data && !Array.isArray(record.matrix_data)
                    ? record.matrix_data.optimality_score
                    : undefined);
                const successVersionNumber = history
                  .slice(index)
                  .filter((r) => r.status !== "failed").length;
                return (
                  <div
                    key={record.id}
                    className="hover:bg-muted/30 flex flex-col justify-between gap-4 p-4 transition-colors sm:flex-row sm:items-center sm:px-6"
                  >
                    <div className="flex w-full items-start gap-3 sm:items-center">
                      <div className="bg-muted mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border sm:mt-0">
                        {record.status === "failed" ? (
                          <AlertTriangle className="text-destructive size-4" />
                        ) : record.status === "success_with_overflow" ? (
                          <TriangleAlert className="size-4 text-amber-500" />
                        ) : (
                          <CalendarDays className="text-muted-foreground size-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="flex flex-wrap items-center gap-2 text-sm font-medium">
                          {record.status === "failed"
                            ? "Generation Failed"
                            : `Timetable Version ${successVersionNumber}`}
                          {record.status === "failed" && (
                            <Badge variant="destructive" className="text-[10px]">
                              Error
                            </Badge>
                          )}
                          {record.status === "success_with_overflow" && (
                            <Badge variant="outline" className="gap-1 border-amber-500/40 text-[10px] text-amber-700 dark:text-amber-300">
                              <TriangleAlert className="size-3" />
                              Overflow
                            </Badge>
                          )}
                          {record.is_active && record.status !== "failed" && (
                            <Badge variant="secondary" className="text-[10px]">
                              Active
                            </Badge>
                          )}
                          {score != null && (
                            <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                              Score {score}/100
                            </Badge>
                          )}
                          {getSlotCount(record) > 0 && (
                            <Badge variant="outline" className="gap-1 text-[10px] tabular-nums">
                              <LayoutGrid className="size-2.5" />
                              {getSlotCount(record)} slots
                            </Badge>
                          )}
                        </h4>
                        <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
                          {format(new Date(record.created_at), "MMMM do, yyyy 'at' h:mm a")}
                          {logs.length > 0 && <span className="ml-2">· {logs.length} log lines</span>}
                        </p>
                        {record.status === "failed" && record.error_message && (
                          <div className="border-destructive/30 bg-destructive/5 text-destructive mt-2 max-h-24 overflow-auto rounded-md border p-2.5 font-mono text-xs whitespace-pre-wrap">
                            {record.error_message}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                      {record.status !== "failed" && !record.is_active && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs"
                          onClick={() => void setAsActive(record.id)}
                        >
                          <CheckCircle2 className="mr-1.5 size-3.5" />
                          Set Active
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs"
                        onClick={() => {
                          void openLogsModal(record);
                        }}
                      >
                        <ScrollText className="mr-1.5 size-3.5" />
                        Logs
                      </Button>
                      {record.status !== "failed" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs"
                          onClick={() => setSelectedTimetableId(record.id)}
                        >
                          <ExternalLink className="mr-1.5 size-3.5" />
                          View
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Delete record"
                        className="text-muted-foreground hover:text-destructive size-8"
                        onClick={() => setPendingDeleteId(record.id)}
                        disabled={isDeletingId === record.id}
                      >
                        {isDeletingId === record.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Trash2 className="size-4" />
                        )}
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
      <Dialog
        open={!!selectedTimetableId}
        onOpenChange={(open) => !open && setSelectedTimetableId(null)}
      >
        <DialogContent className="flex h-[95vh] w-full max-w-[95vw] flex-col overflow-hidden p-6">
          <DialogHeader className="mb-4 shrink-0">
            <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
              <History className="text-muted-foreground size-5" />
              Historical Timetable Preview
            </DialogTitle>
            <DialogDescription>
              Viewing an archived generation — export or print this version.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border bg-background p-4">
            {selectedTimetableId && (
              <MasterTimetableView targetIdProp={selectedTimetableId} hideFullscreen={true} />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
