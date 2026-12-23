"use client";

import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Download, Map, Search, Loader2, ChevronDown, FileText, FileSpreadsheet, Printer, Maximize2, Minimize2 } from "lucide-react";
import ExcelJS from "exceljs";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "@/components/ui/card";
import { createClient } from "@/utils/supabase/client";
import { sanitizeCsvCell } from "@/lib/security";

const DEFAULT_TIMES = [8, 9, 10, 11, 12, 13, 14, 15, 16];
const DAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function normalizeDayLabel(day: string): string {
    const k = day.trim().toLowerCase();
    const map: Record<string, string> = {
        mon: "Mon", monday: "Mon",
        tue: "Tue", tuesday: "Tue",
        wed: "Wed", wednesday: "Wed",
        thu: "Thu", thursday: "Thu",
        fri: "Fri", friday: "Fri",
        sat: "Sat", saturday: "Sat",
        sun: "Sun", sunday: "Sun",
    };
    return map[k] ?? day;
}

function resolveLunchForDay(lunchSetting: number | Record<string, number>, day: string): number {
    if (typeof lunchSetting === "number") return lunchSetting;
    const norm = normalizeDayLabel(day);
    return lunchSetting[norm] ?? lunchSetting[day] ?? Number(Object.values(lunchSetting)[0] ?? 13);
}

const mapMilitaryTo12Hour = (hour: number) => {
    const period = hour >= 12 ? 'PM' : 'AM';
    const h = hour % 12 || 12;
    return `${h.toString().padStart(2, '0')}:00 ${period}`;
};

export default function ResourceHeatmapView() {
    const [searchTerm, setSearchTerm] = useState("");
    interface HeatmapRoom {
        id: string;
        name: string;
        type?: string;
        capacity?: number;
        tags?: string[];
    }
    interface HeatmapSlot {
        day: string;
        time_slot?: number;
        time?: number;
        room?: string;
        subject?: string;
        faculty_id?: string;
        faculty_name?: string;
        faculty?: string;
        targets?: string[];
        type?: string;
    }
    interface FacultySettingRow {
        id: string;
        name?: string | null;
        profile_id?: string | null;
        max_load_hrs?: number | null;
    }
    const [rooms, setRooms] = useState<HeatmapRoom[]>([]);
    const [matrices, setMatrices] = useState<HeatmapSlot[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedDay, setSelectedDay] = useState("Mon");
    const [lunchConfig, setLunchConfig] = useState<number | Record<string, number>>(13);
    const [times, setTimes] = useState<number[]>(DEFAULT_TIMES);

    const [facultyStats, setFacultyStats] = useState<{name: string; slots: number; maxLoad: number}[]>([]);
    const [days, setDays] = useState<string[]>(["Mon","Tue","Wed","Thu","Fri"]);

    const [supabase] = useState(() => createClient());

    useEffect(() => {
        let cancelled = false;
        const fetchHeatmapData = async () => {
            setIsLoading(true);
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) throw new Error("Not logged in");

                const { data: profile } = await supabase
                    .from("profiles")
                    .select("institution_id")
                    .eq("id", user.id)
                    .maybeSingle();
                if (!profile?.institution_id) throw new Error("No institution");

                const instId = profile.institution_id;

                // Fetch institution config, active rooms, active timetable, faculty & colleague directory
                const [instRes, roomsRes, activeTTRes, facRes, colleaguesRes] = await Promise.all([
                    supabase
                        .from("institutions")
                        .select("days_active, operating_hours, lunch_slot")
                        .eq("id", instId)
                        .maybeSingle(),
                    supabase
                        .from("rooms")
                        .select("*")
                        .eq("institution_id", instId)
                        .eq("is_archived", false)
                        .order("name"),
                    supabase
                        .from("generated_timetables")
                        .select("matrix_data")
                        .eq("institution_id", instId)
                        .eq("is_active", true)
                        .maybeSingle(),
                    supabase
                        .from("faculty_settings")
                        .select("id, name, profile_id, max_load_hrs")
                        .eq("institution_id", instId)
                        .eq("is_archived", false),
                    supabase.rpc("get_institution_colleagues"),
                ]);

                if (cancelled) return;

                const inst = instRes.data;
                if (inst?.lunch_slot != null) {
                    if (typeof inst.lunch_slot === "object") {
                        setLunchConfig(inst.lunch_slot as Record<string, number>);
                    } else {
                        setLunchConfig(Number(inst.lunch_slot));
                    }
                }
                if (Array.isArray(inst?.operating_hours) && inst.operating_hours.length > 0) {
                    const hrs = inst.operating_hours
                        .map((h: unknown) => Number(h))
                        .filter((h: number) => Number.isFinite(h))
                        .sort((a: number, b: number) => a - b);
                    if (hrs.length > 0) setTimes(hrs);
                }

                setRooms(roomsRes.data || []);

                let timetable = activeTTRes.data;
                if (!timetable) {
                    const { data: latestTT } = await supabase
                        .from("generated_timetables")
                        .select("matrix_data")
                        .eq("institution_id", instId)
                        .in("status", ["success", "success_with_overflow"])
                        .order("created_at", { ascending: false })
                        .limit(1)
                        .maybeSingle();
                    timetable = latestTT;
                }

                if (cancelled) return;

                const raw = timetable?.matrix_data;

                // Handle both {schedule: [...]} and flat array formats
                let slots: HeatmapSlot[] = [];
                if (Array.isArray(raw)) slots = raw as HeatmapSlot[];
                else if (raw?.schedule && Array.isArray(raw.schedule)) slots = raw.schedule as HeatmapSlot[];
                else if (raw && typeof raw === "object") slots = Object.values(raw).filter(Array.isArray).flat() as HeatmapSlot[];
                slots = slots.map((s) => ({
                    ...s,
                    day: normalizeDayLabel(s.day ?? ""),
                    time_slot: s.time_slot ?? s.time,
                }));
                setMatrices(slots);

                // Derive days from institution config + active timetable slots
                const instDays = Array.isArray(inst?.days_active)
                    ? (inst.days_active as string[]).map(normalizeDayLabel).filter(Boolean)
                    : [];
                const slotDays = slots.map((s) => s.day).filter(Boolean);
                const uniqueDays = [...new Set([...instDays, ...slotDays])].sort(
                    (a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b)
                );
                if (uniqueDays.length > 0) {
                    setDays(uniqueDays);
                    setSelectedDay(uniqueDays[0]);
                }

                // Expand time axis if timetable has slots outside configured operating_hours
                const slotHours = slots
                    .map((s) => s.time_slot)
                    .filter((t): t is number => typeof t === "number" && Number.isFinite(t));
                if (slotHours.length > 0 && (!inst?.operating_hours || !inst.operating_hours.length)) {
                    const minH = Math.min(...slotHours);
                    const maxH = Math.max(...slotHours);
                    setTimes(Array.from({ length: maxH - minH + 1 }, (_, i) => minH + i));
                }

                // Build faculty utilisation stats using safe RPC for registered names
                const colleagueMap = new globalThis.Map<string, { id: string; full_name: string | null; role: string }>();
                ((colleaguesRes.data ?? []) as Array<{ id: string; full_name: string | null; role: string }>).forEach((c) => {
                    colleagueMap.set(c.id, c);
                });

                const facMap: Record<string, { slots: number; maxLoad: number; name: string }> = {};
                slots.forEach((s) => {
                    const key = s.faculty_id ?? s.faculty ?? "Unknown";
                    if (!facMap[key]) facMap[key] = { name: s.faculty_name ?? s.faculty ?? key, slots: 0, maxLoad: 0 };
                    facMap[key].slots++;
                });

                const facRows = (facRes.data ?? []) as FacultySettingRow[];
                facRows.forEach((f) => {
                    const prof = f.profile_id ? colleagueMap.get(f.profile_id) : undefined;
                    const resolvedName = (prof?.role === "faculty" && prof?.full_name)
                        ? prof.full_name
                        : (f.name ?? "");
                    const key = f.id;
                    if (facMap[key]) {
                        facMap[key].maxLoad = f.max_load_hrs ?? 0;
                        if (resolvedName) facMap[key].name = resolvedName;
                    }
                });
                // Secondary pass: match unresolved entries (maxLoad still 0) by faculty_settings.name
                facRows.forEach((f) => {
                    const prof = f.profile_id ? colleagueMap.get(f.profile_id) : undefined;
                    const resolvedName = (prof?.role === "faculty" && prof?.full_name)
                        ? prof.full_name
                        : (f.name ?? "");
                    const nameKey = Object.keys(facMap).find(k => facMap[k].name === (f.name ?? ""));
                    if (nameKey && facMap[nameKey].maxLoad === 0) {
                        facMap[nameKey].maxLoad = f.max_load_hrs ?? 0;
                        if (resolvedName) facMap[nameKey].name = resolvedName;
                    }
                });
                setFacultyStats(Object.values(facMap).sort((a, b) => b.slots - a.slots));

            } catch (err) {
                console.warn("Heatmap fetch warning:", err);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        void fetchHeatmapData();
        return () => { cancelled = true; };
    }, [supabase]);

    const lunchSlot = resolveLunchForDay(lunchConfig, selectedDay);

    const getStatus = (roomId: string, timeIndex: number) => {
        if (timeIndex === lunchSlot) return "lunch";

        const isOccupied = matrices.some(m => m.room === roomId && m.time_slot === timeIndex && m.day === selectedDay);
        return isOccupied ? "occupied" : "free";
    };

    const getSlotInfo = (roomId: string, timeIndex: number) => {
        return matrices.find(m => m.room === roomId && m.time_slot === timeIndex && m.day === selectedDay) ?? null;
    };

    const filteredRooms = rooms.filter(r => r.name.toLowerCase().includes(searchTerm.toLowerCase()));

    // Analytics Calculation for Legend
    const workingTimes = times.filter(t => t !== lunchSlot);
    const totalSlots = filteredRooms.length * workingTimes.length;
    let occupiedCount = 0;

    if (totalSlots > 0) {
        filteredRooms.forEach(room => {
            workingTimes.forEach(time => {
                if (getStatus(room.name, time) === "occupied") occupiedCount++;
            });
        });
    }

    const occupiedPct = totalSlots > 0 ? Math.round((occupiedCount / totalSlots) * 100) : 0;
    const availablePct = totalSlots > 0 ? 100 - occupiedPct : 0;

    // Fullscreen and Export Handlers
    const containerRef = useRef<HTMLDivElement>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        const handleFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            containerRef.current?.requestFullscreen().catch(err => console.error(err));
        } else {
            document.exitFullscreen();
        }
    };

    const exportToCSV = () => {
        if (filteredRooms.length === 0) { toast.warning("Nothing to export", { description: "No rooms match the current filter." }); return; }

        const headers = ["Resource", ...times.map(t => mapMilitaryTo12Hour(t))];
        const rows = filteredRooms.map(room => {
            const rowData = [room.name];
            times.forEach(time => {
                if (time === lunchSlot) {
                    rowData.push("Lunch Break");
                } else {
                    const classInfo = matrices.find(m => m.room === room.name && m.time_slot === time && m.day === selectedDay);
                    if (classInfo) {
                        const facName = classInfo.faculty_name ?? classInfo.faculty ?? classInfo.faculty_id ?? "TBD";
                        rowData.push(`Occupied (${classInfo.subject ?? "Class"} by ${facName})`);
                    } else {
                        rowData.push("Available");
                    }
                }
            });
            return rowData;
        });

        const csvContent = [
            headers.map(sanitizeCsvCell).join(","),
            ...rows.map(row => row.map(sanitizeCsvCell).join(",")),
        ].join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", `Resource_Heatmap_${selectedDay}_${new Date().getTime()}.csv`);
        link.style.visibility = "hidden";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 100);
    };

    const exportToExcel = async () => {
        if (filteredRooms.length === 0) { toast.warning("Nothing to export", { description: "No rooms match the current filter." }); return; }
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet(`Heatmap ${selectedDay}`);
        const headers = ["Resource", ...times.map(t => mapMilitaryTo12Hour(t))];
        worksheet.addRow(headers);
        worksheet.getRow(1).font = { bold: true };

        filteredRooms.forEach(room => {
            const row: string[] = [room.name];
            times.forEach(time => {
                if (time === lunchSlot) {
                    row.push("Lunch Break");
                } else {
                    const classInfo = matrices.find(m => m.room === room.name && m.time_slot === time && m.day === selectedDay);
                    if (classInfo) {
                        const facName = classInfo.faculty_name ?? classInfo.faculty ?? classInfo.faculty_id ?? "TBD";
                        row.push(`Occupied\n${classInfo.subject ?? "Class"}\nFaculty: ${facName}`);
                    } else {
                        row.push("Available");
                    }
                }
            });
            const addedRow = worksheet.addRow(row);
            addedRow.alignment = { wrapText: true, vertical: "middle" };
        });

        worksheet.columns = [{ width: 15 }, ...times.map(() => ({ width: 25 }))];
        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `Resource_Heatmap_${selectedDay}_${Date.now()}.xlsx`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    };

    const exportToPDF = () => {
        window.print();
    };

    return (
        <div ref={containerRef} className={`space-y-6 ${isFullscreen ? "p-6 bg-background min-h-screen overflow-auto" : ""}`}>
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center print:hidden">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">Resource Heatmap</h1>
                    <p className="text-muted-foreground mt-0.5 text-sm">
                        Live room occupancy and weekly faculty load distribution.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-full sm:w-56">
                        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                        <Input
                            placeholder="Search rooms..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-9 h-9"
                        />
                    </div>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm" className="h-9">
                                <Download className="size-4 mr-2" />
                                Export
                                <ChevronDown className="size-4 ml-2 opacity-50" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuLabel className="text-xs">Data Formats</DropdownMenuLabel>
                            <DropdownMenuItem onClick={exportToCSV}>
                                <FileText className="size-4 mr-2" />
                                CSV Flat Data
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={exportToExcel}>
                                <FileSpreadsheet className="size-4 mr-2" />
                                Excel 2D Grid
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel className="text-xs">Printable</DropdownMenuLabel>
                            <DropdownMenuItem onClick={exportToPDF}>
                                <Printer className="size-4 mr-2" />
                                Save as PDF
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <Button size="sm" className="h-9" onClick={toggleFullscreen}>
                        {isFullscreen ? <Minimize2 className="size-4 mr-2" /> : <Maximize2 className="size-4 mr-2" />}
                        {isFullscreen ? "Exit" : "Fullscreen"}
                    </Button>
                </div>
            </div>

            <div className="print:hidden">
                <ToggleGroup
                    type="single"
                    variant="outline"
                    size="sm"
                    spacing={0}
                    value={selectedDay}
                    onValueChange={(value) => { if (value) setSelectedDay(value); }}
                >
                    {days.map((day) => (
                        <ToggleGroupItem key={day} value={day} className="px-4 text-xs font-medium">
                            {day}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 print:block">
                <div className="md:col-span-1 space-y-4 print:hidden">
                    <Card className="shadow-xs">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm font-medium">Status Legend</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3 text-sm">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="size-2.5 rounded-full bg-emerald-500" />
                                    <span className="text-muted-foreground">Available</span>
                                </div>
                                <span className="font-medium tabular-nums">{availablePct}%</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="size-2.5 rounded-full bg-primary" />
                                    <span className="text-muted-foreground">Occupied</span>
                                </div>
                                <span className="font-medium tabular-nums">{occupiedPct}%</span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="shadow-xs">
                        <CardContent className="p-4 flex gap-3 items-center">
                            <div className="size-9 rounded-lg bg-muted border flex items-center justify-center shrink-0">
                                <Map className="size-4 text-muted-foreground" />
                            </div>
                            <div>
                                <p className="text-sm font-medium">Campus Overview</p>
                                <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                                    Tracking {rooms.length} physical rooms.
                                </p>
                            </div>
                        </CardContent>
                    </Card>

                    {facultyStats.length > 0 && (
                        <Card className="shadow-xs">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium">Faculty Load</CardTitle>
                                <CardDescription className="text-xs">Weekly slots vs max load</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3 pt-0">
                                {facultyStats.slice(0, 8).map((f, i) => {
                                    const pct = f.maxLoad > 0 ? Math.min(100, Math.round((f.slots / f.maxLoad) * 100)) : null;
                                    return (
                                        <div key={i} className="space-y-1">
                                            <div className="flex justify-between text-xs gap-2">
                                                <span className="truncate max-w-[130px]" title={f.name}>{f.name}</span>
                                                <span className={`font-mono font-medium shrink-0 tabular-nums ${pct != null && pct >= 90 ? "text-destructive" : "text-muted-foreground"}`}>
                                                    {pct == null ? `${f.slots}h / —` : `${f.slots}/${f.maxLoad}h`}
                                                </span>
                                            </div>
                                            <Progress value={pct ?? 0} className="h-1.5" />
                                        </div>
                                    );
                                })}
                                {facultyStats.length > 8 && (
                                    <p className="text-xs text-muted-foreground text-center">+{facultyStats.length - 8} more faculty</p>
                                )}
                            </CardContent>
                        </Card>
                    )}
                </div>

                <div className="md:col-span-3">
                    <div className="border rounded-xl bg-card overflow-hidden shadow-xs">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm whitespace-nowrap">
                                <thead className="bg-muted/50 border-b">
                                    <tr>
                                        <th className="px-4 py-3 font-medium text-muted-foreground">Resource</th>
                                        {times.map(time => (
                                            <th key={time} className="px-2 py-3 font-medium text-muted-foreground text-center w-24 text-xs">
                                                {mapMilitaryTo12Hour(time)}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {isLoading ? (
                                        <tr>
                                            <td colSpan={times.length + 1} className="py-20 text-center text-muted-foreground text-sm">
                                                <Loader2 className="size-6 animate-spin mx-auto mb-2 opacity-60" />
                                                Loading room occupancy matrix...
                                            </td>
                                        </tr>
                                    ) : filteredRooms.length === 0 ? (
                                        <tr>
                                            <td colSpan={times.length + 1} className="py-20 text-center text-muted-foreground">
                                                <div className="size-12 bg-muted border rounded-xl flex items-center justify-center mx-auto mb-3">
                                                    <Map className="size-6 text-muted-foreground" />
                                                </div>
                                                <h3 className="text-base font-semibold text-foreground">
                                                    {searchTerm ? `No rooms match "${searchTerm}"` : "No Data Available"}
                                                </h3>
                                                <p className="text-sm mt-1">
                                                    {searchTerm ? "Try a different search filter." : "Please ensure you have generated a timetable or added physical rooms."}
                                                </p>
                                            </td>
                                        </tr>
                                    ) : filteredRooms.map((room) => (
                                        <tr key={room.id} className="hover:bg-muted/20 transition-colors">
                                            <td className="px-4 py-3">
                                                <div className="font-medium">{room.name}</div>
                                                <div className="text-xs text-muted-foreground tabular-nums">Cap: {room.capacity} · {room.type || "theory"}</div>
                                            </td>
                                            {times.map((time) => {
                                                const status = getStatus(room.name, time);
                                                const slotInfo = status === "occupied" ? getSlotInfo(room.name, time) : null;
                                                return (
                                                    <td key={time} className="px-2 py-3 text-center">
                                                        {status === "lunch" ? (
                                                            <div className="w-full h-8 flex items-center justify-center rounded-md bg-muted/50 text-[10px] text-muted-foreground">
                                                                Break
                                                            </div>
                                                        ) : (
                                                            <div
                                                                title={slotInfo ? `${slotInfo.subject ?? ""} · ${slotInfo.faculty_name ?? slotInfo.faculty_id ?? "Faculty TBD"} · ${slotInfo.type ?? ""}` : undefined}
                                                                className={`w-full h-8 rounded-md border flex items-center justify-center ${
                                                                    status === "free"
                                                                        ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400"
                                                                        : "bg-primary/10 border-primary/25 text-foreground"
                                                                }`}
                                                            >
                                                                <span className="text-[10px] font-mono font-medium uppercase">
                                                                    {status === "occupied" && slotInfo?.subject
                                                                        ? slotInfo.subject.slice(0, 6)
                                                                        : status.slice(0, 4)}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
            <style jsx global>{`
                @media print {
                    body { background: white !important; }
                    table { font-size: 10px !important; }
                }
            `}</style>
        </div>
    );
}
