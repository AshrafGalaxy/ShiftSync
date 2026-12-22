"use client";

import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
    Filter, Download, Maximize2, Minimize2, Loader2, CalendarDays,
    FileSpreadsheet, Calendar as CalendarIcon, Printer, ChevronDown,
    ChevronRight, Lock, Unlock, Send, AlertTriangle, X, Users, Search, Mail
} from "lucide-react";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { createClient } from "@/utils/supabase/client";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const TIMES = [8, 9, 10, 11, 12, 13, 14, 15, 16];

const mapMilitaryTo12Hour = (hour: number) => {
    const period = hour >= 12 ? "PM" : "AM";
    const h = hour % 12 || 12;
    return `${h.toString().padStart(2, "0")}:00 ${period}`;
};

export interface TimetableSlot {
    workload_id?: string;
    day: string;
    time: number;
    subject: string;
    faculty: string;
    room: string;
    targets: string[];
    type: string;
    needs_room_assignment: boolean;
}

interface RawScheduleEntry {
    workload_id?: string;
    day: string;
    time_slot: number;
    subject: string;
    faculty_name?: string;
    faculty_id?: string;
    room: string;
    targets?: string[];
    type?: string;
    needs_room_assignment?: boolean;
}

const makePinKey = (slot: TimetableSlot) =>
    JSON.stringify([slot.workload_id ?? "", slot.room, slot.day, slot.time]);

function SlotCard({
    slot,
    isPinned,
    sub,
    onTogglePin,
}: {
    slot: TimetableSlot;
    isPinned: boolean;
    sub?: { substitute_faculty_name: string; id: string };
    onTogglePin: (slot: TimetableSlot) => void;
}) {
    const subjectParts = slot.subject.split("_");
    const subjectCode = subjectParts.length > 1 ? subjectParts[0] : "";
    const subjectName = subjectParts.length > 1 ? subjectParts.slice(1).join(" ") : slot.subject;

    const colorScheme =
        slot.needs_room_assignment
            ? { card: isPinned ? "bg-amber-100/80 dark:bg-amber-500/30 border-amber-400" : "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 hover:border-amber-400", badge: "bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300", code: "text-amber-800 dark:text-amber-300", title: "text-amber-950 dark:text-amber-100" }
            : slot.type === "tutorial"
                ? { card: isPinned ? "bg-purple-100/80 dark:bg-purple-500/30 border-purple-400" : "bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/20 hover:border-purple-400", badge: "bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300", code: "text-purple-800 dark:text-purple-300", title: "text-purple-950 dark:text-purple-100" }
                : slot.type === "lab"
                    ? { card: isPinned ? "bg-teal-100/80 dark:bg-teal-500/30 border-teal-400" : "bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/20 hover:border-teal-400", badge: "bg-teal-100 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300", code: "text-teal-800 dark:text-teal-300", title: "text-teal-950 dark:text-teal-100" }
                    : { card: isPinned ? "bg-blue-100/80 dark:bg-blue-500/30 border-blue-400" : "bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/20 hover:border-blue-400", badge: "bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300", code: "text-blue-800 dark:text-blue-300", title: "text-blue-950 dark:text-blue-100" };

    return (
        <div className={`w-full rounded-lg p-2 flex flex-col justify-between border transition-all hover:-translate-y-0.5 hover:shadow-md relative group/card ${colorScheme.card}`}>
            {slot.workload_id && (
                <button
                    type="button"
                    aria-label={isPinned ? "Unpin class assignment" : "Pin class assignment"}
                    className={`absolute top-1 right-1 p-1 rounded-md opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 transition-opacity z-10 ${isPinned ? "opacity-100 bg-white shadow-sm dark:bg-slate-800" : "bg-white/80 dark:bg-slate-800/80"}`}
                    onClick={(e) => { e.stopPropagation(); onTogglePin(slot); }}
                    title={isPinned ? "Unpin class assignment" : "Pin this slot to prevent shuffling"}
                >
                    {isPinned ? <Lock className="w-3 h-3 text-red-500" /> : <Unlock className="w-3 h-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" />}
                </button>
            )}

            <div className="flex justify-between items-start mb-1 pr-4">
                <Badge variant="outline" className={`text-[9px] px-1 py-0 h-4 border-none truncate max-w-[60%] shrink-0 ${colorScheme.badge}`}>
                    {slot.targets.join(", ")}
                </Badge>
                <span className={`text-[10px] font-medium truncate ml-1 ${slot.needs_room_assignment ? "text-amber-600 dark:text-amber-400 font-semibold" : "text-slate-500 dark:text-slate-400"}`}>
                    {slot.needs_room_assignment ? (
                        <><AlertTriangle className="w-3 h-3 inline mr-0.5" />TBD</>
                    ) : slot.room}
                </span>
            </div>

            {subjectCode && (
                <p className={`text-[10px] tracking-wider uppercase opacity-80 mb-0.5 font-semibold ${colorScheme.code}`}>
                    {subjectCode}
                </p>
            )}

            <p className={`text-xs font-bold leading-tight ${colorScheme.title}`}>
                {subjectName}
            </p>

            <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                <div className="w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-700 flex justify-center items-center overflow-hidden shrink-0">
                    <span className="text-[8px]">{(sub ? sub.substitute_faculty_name : slot.faculty)?.charAt(0)}</span>
                </div>
                <p className={`text-[10px] font-medium truncate ${sub ? "text-amber-600 dark:text-amber-400" : "text-slate-600 dark:text-slate-400"}`}>
                    {sub ? sub.substitute_faculty_name : slot.faculty}
                </p>
                {sub && <span className="text-[8px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 px-1 rounded">SUB</span>}
            </div>
        </div>
    );
}

function escapeIcsText(val: string): string {
    return val
        .replace(/\\/g, "\\\\")
        .replace(/;/g, "\\;")
        .replace(/,/g, "\\,")
        .replace(/\r?\n/g, "\\n");
}

export function MasterTimetableView({ targetIdProp, hideFullscreen }: { targetIdProp?: string; hideFullscreen?: boolean } = {}) {
    const searchParams = useSearchParams();
    const targetId = targetIdProp || searchParams.get("id");

    const [activeFilter, setActiveFilter] = useState("All Divisions");
    const [facultyFilter, setFacultyFilter] = useState("All Faculty");
    const [searchQuery, setSearchQuery] = useState("");
    const [availableFilters, setAvailableFilters] = useState<string[]>(["All Divisions"]);
    const [availableFaculty, setAvailableFaculty] = useState<string[]>(["All Faculty"]);
    const [slots, setSlots] = useState<TimetableSlot[]>([]);
    const [days, setDays] = useState<string[]>(DAYS);
    const [times, setTimes] = useState<number[]>(TIMES);
    const [isLoading, setIsLoading] = useState(true);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [pinnedClasses, setPinnedClasses] = useState<string[]>([]);
    const [instId, setInstId] = useState<string | null>(null);
    const [instName, setInstName] = useState<string>("your institution");
    const [timezone, setTimezone] = useState<string>("Asia/Kolkata");
    const [userRole, setUserRole] = useState<string>("user");
    const [isNotifying, setIsNotifying] = useState(false);
    const [lunchSlot, setLunchSlot] = useState<number | Record<string, number>>(13);
    const [overflowCount, setOverflowCount] = useState<number>(0);
    const [overflowBannerDismissed, setOverflowBannerDismissed] = useState(false);
    const [showRoomUtil, setShowRoomUtil] = useState(false);
    const [substitutions, setSubstitutions] = useState<Record<string, { substitute_faculty_name: string; id: string }>>({});
    const gridRef = useRef<HTMLDivElement>(null);
    const [supabase] = useState(() => createClient());

    const togglePin = (slot: TimetableSlot) => {
        if (!instId || !slot.workload_id) return;
        const key = makePinKey(slot);
        const newPins = pinnedClasses.includes(key)
            ? pinnedClasses.filter(k => k !== key)
            : [...pinnedClasses, key];
        setPinnedClasses(newPins);
        localStorage.setItem(`pinned_classes_${instId}`, JSON.stringify(newPins));
    };

    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener("fullscreenchange", handleFullscreenChange);
        return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
    }, []);

    useEffect(() => {
        let cancelled = false;
        const fetchLatestTimetable = async () => {
            setIsLoading(true);
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) throw new Error("Not logged in");

                const { data: profile } = await supabase.from("profiles").select("institution_id, role").eq("id", user.id).maybeSingle();
                if (!profile?.institution_id) throw new Error("No institution");
                if (cancelled) return;
                setInstId(profile.institution_id);
                setUserRole(profile.role ?? "user");

                const { data: instData } = await supabase
                    .from("institutions")
                    .select("name, timezone, lunch_slot, days_active, time_slots")
                    .eq("id", profile.institution_id)
                    .maybeSingle();

                const resolvedLunch = instData?.lunch_slot ?? 13;
                const resolvedDays = instData?.days_active?.length ? instData.days_active : DAYS;
                const resolvedTimes = instData?.time_slots?.length ? instData.time_slots : TIMES;

                if (!cancelled) {
                    if (instData?.name) setInstName(instData.name);
                    if (instData?.timezone) setTimezone(instData.timezone);
                    setLunchSlot(resolvedLunch);
                    setDays(resolvedDays);
                    setTimes(resolvedTimes);
                }

                const storedPins = localStorage.getItem(`pinned_classes_${profile.institution_id}`);
                if (storedPins && !cancelled) {
                    try {
                        const parsed = JSON.parse(storedPins);
                        if (Array.isArray(parsed)) setPinnedClasses(parsed);
                    } catch {
                        // ignore corrupted storage
                    }
                }

                const cacheKey = `tt_cache_${profile.institution_id}${targetId ? `_${targetId}` : ""}`;
                const forceRefresh = localStorage.getItem("force_tt_refresh");

                if (!forceRefresh) {
                    const cachedData = sessionStorage.getItem(cacheKey);
                    if (cachedData) {
                        const parsedCache = JSON.parse(cachedData);
                        if (!cancelled) {
                            setSlots(parsedCache.slots ?? []);
                            setAvailableFilters(parsedCache.filters ?? ["All Divisions"]);
                            setAvailableFaculty(parsedCache.facultyFilters ?? ["All Faculty"]);
                            setOverflowCount(parsedCache.overflowCount ?? 0);
                            if (parsedCache.lunch) setLunchSlot(parsedCache.lunch);
                            if (parsedCache.days) setDays(parsedCache.days);
                            if (parsedCache.times) setTimes(parsedCache.times);
                            setIsLoading(false);
                        }
                        return;
                    }
                } else {
                    localStorage.removeItem("force_tt_refresh");
                }

                let query = supabase
                    .from("generated_timetables")
                    .select("matrix_data")
                    .eq("institution_id", profile.institution_id);

                if (targetId) {
                    query = query.eq("id", targetId);
                } else {
                    query = query.eq("is_active", true).order("created_at", { ascending: false }).limit(1);
                }

                const { data: latestTimetable, error } = await query.maybeSingle();
                if (error) {
                    console.error("Timetable Fetch Error:", error);
                }

                if (cancelled) return;

                if (latestTimetable?.matrix_data?.schedule) {
                    const schedule = latestTimetable.matrix_data.schedule ?? [];
                    const mappedSlots: TimetableSlot[] = schedule.map((entry: RawScheduleEntry) => {
                        const normType = (entry.type ?? "").toLowerCase();
                        const upperSub = (entry.subject ?? "").toUpperCase();
                        const mappedType = normType === "tutorial" || upperSub.includes("TUT")
                            ? "tutorial"
                            : normType === "lab" || normType === "practical" || upperSub.includes("LAB")
                                ? "lab"
                                : "theory";
                        return {
                            workload_id: entry.workload_id,
                            day: entry.day,
                            time: entry.time_slot,
                            subject: entry.subject,
                            faculty: entry.faculty_name || entry.faculty_id || "TBD",
                            room: entry.room,
                            targets: entry.targets || [],
                            type: mappedType,
                            needs_room_assignment: entry.needs_room_assignment ?? false,
                        };
                    });
                    setSlots(mappedSlots);

                    const overflow = mappedSlots.filter((s) => s.needs_room_assignment).length;
                    setOverflowCount(overflow);
                    setOverflowBannerDismissed(false);

                    const uniqueTargets = Array.from(new Set(mappedSlots.flatMap((s) => s.targets)));
                    const filters = ["All Divisions", ...uniqueTargets];
                    setAvailableFilters(filters);

                    const uniqueFaculty = Array.from(new Set(mappedSlots.map((s) => s.faculty).filter(Boolean)));
                    const facultyFilters = ["All Faculty", ...uniqueFaculty];
                    setAvailableFaculty(facultyFilters);

                    sessionStorage.setItem(cacheKey, JSON.stringify({
                        slots: mappedSlots,
                        filters,
                        facultyFilters,
                        overflowCount: overflow,
                        lunch: resolvedLunch,
                        days: resolvedDays,
                        times: resolvedTimes,
                    }));
                } else {
                    setSlots([]);
                    setOverflowCount(0);
                }
            } catch (err) {
                console.warn("No timetable to display:", err);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        void fetchLatestTimetable();
        return () => { cancelled = true; };
    }, [supabase, targetId]);

    useEffect(() => {
        if (!instId) return;
        let cancelled = false;
        (async () => {
            const { data } = await supabase
                .from("substitutions")
                .select("id, day, time_slot, subject_code, substitute_faculty_name")
                .eq("institution_id", instId)
                .eq("status", "active");
            if (!data || cancelled) return;
            const map: Record<string, { substitute_faculty_name: string; id: string }> = {};
            data.forEach((s: { day: string; time_slot: number | string; subject_code: string; substitute_faculty_name: string; id: string }) => {
                map[`${s.day}|${Number(s.time_slot)}|${s.subject_code}`] = { substitute_faculty_name: s.substitute_faculty_name, id: s.id };
            });
            setSubstitutions(map);
        })();
        return () => { cancelled = true; };
    }, [supabase, instId]);

    const isLunchTime = (day: string, time: number): boolean => {
        if (typeof lunchSlot === "object" && lunchSlot !== null && !Array.isArray(lunchSlot)) {
            return lunchSlot[day] === time;
        }
        return time === lunchSlot;
    };

    const matchesActiveFilters = (s: TimetableSlot): boolean => {
        const matchDiv = activeFilter === "All Divisions" || s.targets.includes(activeFilter);
        const matchFac = facultyFilter === "All Faculty" || s.faculty === facultyFilter;
        const q = searchQuery.trim().toLowerCase();
        const matchSearch = !q
            || s.subject.toLowerCase().includes(q)
            || (s.faculty ?? "").toLowerCase().includes(q)
            || (s.room ?? "").toLowerCase().includes(q)
            || s.targets.some(t => t.toLowerCase().includes(q));
        return matchDiv && matchFac && matchSearch;
    };

    const visibleSlots = slots.filter(matchesActiveFilters);

    const exportToExcel = () => {
        if (visibleSlots.length === 0) {
            toast.warning("Nothing to export", { description: "No matching timetable slots to export." });
            return;
        }

        const activeDays = days;
        const activeTimes = times;
        const wb = XLSX.utils.book_new();
        const ws: XLSX.WorkSheet = {};
        const merges: XLSX.Range[] = [];

        ws["!cols"] = [{ wch: 10 }, ...activeTimes.map(() => ({ wch: 30 }))];

        const formatCard = (s: TimetableSlot): string => {
            const parts = s.subject.split("_");
            const code = parts.length > 1 ? parts[0] : "";
            const name = parts.length > 1 ? parts.slice(1).join(" ") : s.subject;
            const typeLabel = s.type === "tutorial" ? "TUT" : s.type === "lab" ? "LAB" : "LEC";
            return [
                code ? `[${typeLabel}] ${code}` : `[${typeLabel}]`,
                name,
                `Faculty: ${s.faculty}`,
                s.needs_room_assignment ? "Room: TBD (Overflow)" : `Room: ${s.room}`,
                `Groups: ${s.targets.join(", ")}`,
            ].join("\n");
        };

        const encodeCell = (r: number, c: number) => XLSX.utils.encode_cell({ r, c });
        ws[encodeCell(0, 0)] = { v: "Day \\ Time", t: "s" };
        activeTimes.forEach((time, ci) => {
            ws[encodeCell(0, ci + 1)] = { v: mapMilitaryTo12Hour(time), t: "s" };
        });

        let rowIdx = 1;
        activeDays.forEach(day => {
            const slotCounts = activeTimes.map(time => {
                if (isLunchTime(day, time)) return 1;
                return visibleSlots.filter(s => s.day === day && s.time === time).length || 1;
            });
            const maxRows = Math.max(...slotCounts, 1);

            ws[encodeCell(rowIdx, 0)] = { v: day, t: "s" };
            if (maxRows > 1) {
                merges.push({ s: { r: rowIdx, c: 0 }, e: { r: rowIdx + maxRows - 1, c: 0 } });
            }

            activeTimes.forEach((time, ci) => {
                const colIdx = ci + 1;
                if (isLunchTime(day, time)) {
                    ws[encodeCell(rowIdx, colIdx)] = { v: "Lunch Break", t: "s" };
                    if (maxRows > 1) merges.push({ s: { r: rowIdx, c: colIdx }, e: { r: rowIdx + maxRows - 1, c: colIdx } });
                    return;
                }
                const cellSlots = visibleSlots.filter(s => s.day === day && s.time === time);
                if (cellSlots.length === 0) {
                    ws[encodeCell(rowIdx, colIdx)] = { v: "", t: "s" };
                    if (maxRows > 1) merges.push({ s: { r: rowIdx, c: colIdx }, e: { r: rowIdx + maxRows - 1, c: colIdx } });
                } else if (cellSlots.length === 1) {
                    ws[encodeCell(rowIdx, colIdx)] = { v: formatCard(cellSlots[0]), t: "s" };
                    if (maxRows > 1) merges.push({ s: { r: rowIdx, c: colIdx }, e: { r: rowIdx + maxRows - 1, c: colIdx } });
                } else {
                    cellSlots.forEach((slot, si) => {
                        ws[encodeCell(rowIdx + si, colIdx)] = { v: formatCard(slot), t: "s" };
                    });
                    for (let si = cellSlots.length; si < maxRows; si++) {
                        ws[encodeCell(rowIdx + si, colIdx)] = { v: "", t: "s" };
                    }
                }
            });

            if (!ws["!rows"]) ws["!rows"] = [];
            for (let ri = rowIdx; ri < rowIdx + maxRows; ri++) {
                ws["!rows"][ri] = { hpt: 80 };
            }
            rowIdx += maxRows;
        });

        if (!ws["!rows"]) ws["!rows"] = [];
        ws["!rows"][0] = { hpt: 26 };
        ws["!merges"] = merges;
        ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rowIdx - 1, c: activeTimes.length } });

        const rawSheetName = activeFilter === "All Divisions" ? "Master Timetable" : `Timetable - ${activeFilter}`;
        const safeSheetName = rawSheetName.replace(/[\\/?*[\]:]/g, "_").slice(0, 31);
        const safeFileFilter = activeFilter === "All Divisions" ? "All" : activeFilter.replace(/[^a-zA-Z0-9_-]/g, "_");
        const dateStamp = new Date().toISOString().split("T")[0];
        const fileName = `ShiftSync_Timetable_${safeFileFilter}_${dateStamp}.xlsx`;

        XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
        XLSX.writeFile(wb, fileName);
        toast.success("Excel exported", { description: `Saved as ${fileName}` });
    };

    const exportToICS = () => {
        if (visibleSlots.length === 0) {
            toast.warning("Nothing to export", { description: "No matching timetable slots to export." });
            return;
        }

        const dayOffsets: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
        const now = new Date();
        const jsDay = now.getDay();
        const daysSinceMonday = (jsDay + 6) % 7;
        const weekMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday);
        const formatIcsDate = (date: Date) => {
            const y = date.getFullYear();
            const m = String(date.getMonth() + 1).padStart(2, "0");
            const d = String(date.getDate()).padStart(2, "0");
            return `${y}${m}${d}`;
        };

        const safeTz = timezone || "UTC";
        let icsContent = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ShiftSync//Timetable Generator//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nX-WR-TIMEZONE:${escapeIcsText(safeTz)}\r\n`;

        visibleSlots.forEach((slot, index) => {
            const offset = dayOffsets[slot.day];
            if (offset === undefined) return;
            const eventDate = new Date(weekMonday.getFullYear(), weekMonday.getMonth(), weekMonday.getDate() + offset);
            const dateStr = formatIcsDate(eventDate);
            const startTime = `${slot.time.toString().padStart(2, "0")}0000`;
            const endTime = `${(slot.time + 1).toString().padStart(2, "0")}0000`;
            const uid = `shiftsync_${Date.now()}_${index}@shiftsync.local`;

            icsContent += "BEGIN:VEVENT\r\n";
            icsContent += `DTSTART;TZID=${safeTz}:${dateStr}T${startTime}\r\n`;
            icsContent += `DTEND;TZID=${safeTz}:${dateStr}T${endTime}\r\n`;
            icsContent += "RRULE:FREQ=WEEKLY\r\n";
            icsContent += `SUMMARY:${escapeIcsText(`[${slot.type.toUpperCase()}] ${slot.subject}`)}\r\n`;
            icsContent += `LOCATION:${escapeIcsText(slot.room)}\r\n`;
            icsContent += `DESCRIPTION:${escapeIcsText(`Faculty: ${slot.faculty}\nBatches: ${slot.targets.join(", ")}`)}\r\n`;
            icsContent += `UID:${uid}\r\n`;
            icsContent += "STATUS:CONFIRMED\r\n";
            icsContent += "END:VEVENT\r\n";
        });

        icsContent += "END:VCALENDAR\r\n";

        const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `ShiftSync_Calendar_${Date.now()}.ics`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    };

    const exportToPDF = async () => {
        if (visibleSlots.length === 0) {
            toast.warning("Nothing to export", { description: "No matching timetable slots to export." });
            return;
        }
        try {
            const { jsPDF } = await import("jspdf");
            const autoTableModule = await import("jspdf-autotable");
            const autoTable = autoTableModule.default;

            const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
            const dateStamp = new Date().toISOString().split("T")[0];
            const filterLabel = `${activeFilter}${facultyFilter !== "All Faculty" ? ` | ${facultyFilter}` : ""}`;

            doc.setFontSize(14);
            doc.setTextColor(15, 23, 42);
            doc.text("ShiftSync Timetable", 14, 14);

            doc.setFontSize(9);
            doc.setTextColor(71, 85, 105);
            doc.text(`Filter: ${filterLabel}   |   Exported: ${dateStamp}`, 14, 20);

            const head = [["Day", ...times.map((t) => mapMilitaryTo12Hour(t))]];
            const body = days.map((day) => {
                const row: string[] = [day];
                times.forEach((time) => {
                    if (isLunchTime(day, time)) {
                        row.push("LUNCH");
                        return;
                    }
                    const matches = visibleSlots.filter((s) => s.day === day && s.time === time);
                    if (matches.length === 0) {
                        row.push("");
                        return;
                    }
                    row.push(
                        matches
                            .map((s) => {
                                const tag = s.type === "tutorial" ? "TUT" : s.type === "lab" ? "LAB" : "LEC";
                                const flag = s.needs_room_assignment ? " *" : "";
                                return `[${tag}] ${s.subject}${flag}\n${s.room} | ${s.faculty}\n${s.targets.join(", ")}`;
                            })
                            .join("\n---\n")
                    );
                });
                return row;
            });

            autoTable(doc, {
                startY: 24,
                head,
                body,
                theme: "grid",
                styles: {
                    fontSize: 6.5,
                    cellPadding: 1.8,
                    valign: "top",
                    overflow: "linebreak",
                    lineColor: [203, 213, 225],
                    lineWidth: 0.2,
                },
                headStyles: {
                    fillColor: [14, 165, 233],
                    textColor: [255, 255, 255],
                    fontStyle: "bold",
                    halign: "center",
                    fontSize: 7,
                },
                columnStyles: {
                    0: { fontStyle: "bold", fillColor: [241, 245, 249], cellWidth: 14, halign: "center", valign: "middle" },
                },
                didParseCell: (data) => {
                    if (data.section === "body" && data.cell.raw === "LUNCH") {
                        data.cell.styles.fillColor = [241, 245, 249];
                        data.cell.styles.textColor = [100, 116, 139];
                        data.cell.styles.halign = "center";
                        data.cell.styles.valign = "middle";
                        data.cell.styles.fontStyle = "bold";
                    }
                },
            });

            doc.setFontSize(7.5);
            doc.setTextColor(100, 116, 139);
            const pageHeight = doc.internal.pageSize.getHeight();
            doc.text("Legend: [LEC] Theory   [LAB] Lab   [TUT] Tutorial   * Needs room assignment (overflow)", 14, pageHeight - 7);

            const safeFilter = activeFilter === "All Divisions" ? "All" : activeFilter.replace(/[^a-zA-Z0-9_-]/g, "_");
            doc.save(`ShiftSync_Timetable_${safeFilter}_${dateStamp}.pdf`);
            toast.success("PDF exported", { description: `Saved as ShiftSync_Timetable_${safeFilter}_${dateStamp}.pdf` });
        } catch (err: unknown) {
            toast.error("PDF export failed", { description: err instanceof Error ? err.message : "Unknown error" });
        }
    };

    const pushToGoogleCalendar = async () => {
        if (!slots || slots.length === 0) {
            toast.warning("Nothing to push", { description: "Generate a timetable first." });
            return;
        }
        const toastId = toast.loading("Pushing to Google Calendar...");
        try {
            const res = await fetch("/api/calendar/push", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(targetId ? { timetable_id: targetId } : {}),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? "Push failed");
            toast.success("Calendar synced", {
                id: toastId,
                description: `${data.message}${data.failed > 0 ? ` (${data.failed} events failed)` : ""}`,
            });
        } catch (err: unknown) {
            toast.error("Calendar push failed", {
                id: toastId,
                description: err instanceof Error ? err.message : "Unknown error",
            });
        }
    };

    const notifyFacultyOptIn = async () => {
        if (userRole !== "admin" || !instId || isNotifying) return;
        setIsNotifying(true);
        const toastId = toast.loading("Sending opt-in timetable notifications...");
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Not authenticated");

            const { data: colleagues, error: colErr } = await supabase.rpc("get_institution_colleagues");
            if (colErr) throw colErr;

            const facultyUsers = ((colleagues ?? []) as Array<{ id: string; full_name: string | null; role: string }>)
                .filter((c) => c.role === "faculty");

            if (facultyUsers.length === 0) {
                toast.info("No linked faculty accounts found to notify.", { id: toastId });
                return;
            }

            let emailed = 0;
            let failed = 0;
            for (const fac of facultyUsers) {
                await supabase.from("notifications").insert({
                    recipient_id: fac.id,
                    sender_id: user.id,
                    type: "timetable_generated",
                    message: `A new timetable has been published for ${instName}. Check your schedule in the Faculty Portal.`,
                    metadata: { institution_id: instId },
                    is_read: false,
                });

                const res = await fetch("/api/email", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        recipientProfileId: fac.id,
                        subject: `New Timetable Published — ${instName}`,
                        type: "timetable_generated",
                        payload: { institutionName: instName },
                    }),
                });
                if (res.ok) emailed++;
                else failed++;
            }

            if (failed === 0) {
                toast.success(`Notified ${emailed} faculty member(s).`, { id: toastId });
            } else {
                toast.warning(`In-app alerts sent; ${emailed} email(s) delivered, ${failed} skipped/rate-limited.`, { id: toastId });
            }
        } catch (err) {
            toast.error("Failed to notify faculty", {
                id: toastId,
                description: err instanceof Error ? err.message : "Unknown error",
            });
        } finally {
            setIsNotifying(false);
        }
    };

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            gridRef.current?.requestFullscreen().catch(err => {
                toast.error("Fullscreen failed", { description: err.message });
            });
        } else {
            document.exitFullscreen();
        }
    };

    const roomUtil = (() => {
        const nonLunchTimes = times.filter(t => {
            if (typeof lunchSlot === "object" && lunchSlot !== null) {
                return !Object.values(lunchSlot).includes(t);
            }
            return t !== lunchSlot;
        });
        const totalSlots = Math.max(1, days.length * nonLunchTimes.length);
        const uniqueMap: Record<string, Set<string>> = {};
        slots.forEach((s) => {
            if (!s.room || s.needs_room_assignment || s.room === "TBD" || s.room === "ONLINE") return;
            if (!uniqueMap[s.room]) uniqueMap[s.room] = new Set();
            uniqueMap[s.room].add(`${s.day}|${s.time}`);
        });
        return Object.entries(uniqueMap)
            .map(([room, set]) => ({
                room,
                used: set.size,
                total: totalSlots,
                pct: Math.round((set.size / totalSlots) * 100),
            }))
            .sort((a, b) => b.pct - a.pct);
    })();

    return (
        <div className="space-y-4 min-h-[calc(100vh-8rem)] flex flex-col pt-2 animate-in fade-in duration-500 print:h-auto print:space-y-2">
            <style>{`
                @media print {
                    @page { size: landscape; margin: 8mm; }
                    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>

            <div className="shrink-0 print:hidden space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 shrink-0">
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">Master Timetable</h1>
                        {slots.length > 0 && (
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${visibleSlots.length === slots.length ? "bg-slate-100 dark:bg-slate-800 text-slate-500" : "bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300"}`}>
                                {visibleSlots.length === slots.length ? `${slots.length} slots` : `${visibleSlots.length} / ${slots.length} slots`}
                            </span>
                        )}
                    </div>
                    <div className="relative flex-1 min-w-[200px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                        <Input
                            aria-label="Search timetable"
                            placeholder="Search subject, faculty, group or room..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-9 h-9 w-full text-sm"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                aria-label="Clear search"
                                onClick={() => setSearchQuery("")}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm" className="h-9 shrink-0">
                                <Download className="w-4 h-4 mr-2" />Export<ChevronDown className="w-4 h-4 ml-2 opacity-50" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuLabel className="text-xs">Spreadsheet</DropdownMenuLabel>
                            <DropdownMenuItem onClick={exportToExcel} className="cursor-pointer text-green-700 dark:text-green-400 focus:text-green-700 focus:bg-green-50 dark:focus:bg-green-950/50">
                                <FileSpreadsheet className="w-4 h-4 mr-2" />Download as Excel (.xlsx)
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel className="text-xs">Calendar Integration</DropdownMenuLabel>
                            <DropdownMenuItem onClick={exportToICS} className="cursor-pointer text-teal-600 focus:text-teal-600 focus:bg-teal-50 dark:focus:bg-teal-950/50">
                                <CalendarIcon className="w-4 h-4 mr-2" />Export to iCal (.ics)
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={pushToGoogleCalendar} className="cursor-pointer text-purple-600 focus:text-purple-600 focus:bg-purple-50 dark:focus:bg-purple-950/50">
                                <Send className="w-4 h-4 mr-2" />Push to Google Calendar
                            </DropdownMenuItem>
                            {userRole === "admin" && !targetId && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuLabel className="text-xs">Distribution (Opt-In)</DropdownMenuLabel>
                                    <DropdownMenuItem
                                        disabled={isNotifying || slots.length === 0}
                                        onClick={() => { void notifyFacultyOptIn(); }}
                                        className="cursor-pointer text-blue-600 focus:text-blue-600 focus:bg-blue-50 dark:focus:bg-blue-950/50"
                                    >
                                        <Mail className="w-4 h-4 mr-2" />Notify Faculty via Email
                                    </DropdownMenuItem>
                                </>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel className="text-xs">Printable</DropdownMenuLabel>
                            <DropdownMenuItem onClick={exportToPDF} className="cursor-pointer text-orange-600 focus:text-orange-600 focus:bg-orange-50 dark:focus:bg-orange-950/50">
                                <Printer className="w-4 h-4 mr-2" />Save as PDF / Print
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    {!hideFullscreen && (
                        <Button size="sm" className="h-9 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20 md:flex hidden shrink-0" onClick={toggleFullscreen}>
                            {isFullscreen ? <Minimize2 className="w-4 h-4 mr-2" /> : <Maximize2 className="w-4 h-4 mr-2" />}
                            {isFullscreen ? "Exit" : "Fullscreen"}
                        </Button>
                    )}
                </div>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        {activeFilter === "All Divisions" ? "Viewing all divisions. Use the filter to isolate a single division's schedule." : `Filtered to: ${activeFilter}`}
                    </p>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <div className="relative">
                            <Filter className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
                            <select
                                aria-label="Filter by division"
                                className="pl-9 pr-4 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-md text-sm font-medium focus:ring-2 focus:ring-blue-500 appearance-none h-9"
                                value={activeFilter}
                                onChange={(e) => setActiveFilter(e.target.value)}
                            >
                                {availableFilters.map(f => <option key={f} value={f}>{f}</option>)}
                            </select>
                        </div>
                        <div className="relative">
                            <Users className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
                            <select
                                aria-label="Filter by faculty"
                                className="pl-9 pr-4 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-md text-sm font-medium focus:ring-2 focus:ring-blue-500 appearance-none h-9"
                                value={facultyFilter}
                                onChange={(e) => setFacultyFilter(e.target.value)}
                            >
                                {availableFaculty.map(f => <option key={f} value={f}>{f}</option>)}
                            </select>
                        </div>
                    </div>
                </div>
            </div>

            {overflowCount > 0 && !overflowBannerDismissed && (
                <div className="shrink-0 flex items-start gap-3 px-4 py-3 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 text-sm print:hidden animate-in slide-in-from-top-2 duration-300">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
                    <div className="flex-1">
                        <span className="font-semibold">{overflowCount} class slot{overflowCount !== 1 ? "s" : ""} have no matching room</span>
                        <span className="font-normal ml-1 text-amber-700 dark:text-amber-300">— marked <span className="font-semibold inline-flex items-center gap-0.5"><AlertTriangle className="w-3.5 h-3.5" />TBD</span> in the grid. Add a matching room in Data Manager and regenerate.</span>
                    </div>
                    <button
                        type="button"
                        aria-label="Dismiss overflow warning"
                        onClick={() => setOverflowBannerDismissed(true)}
                        className="p-1 rounded-md hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors shrink-0"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {roomUtil.length > 0 && slots.length > 0 && (
                <div className="shrink-0 print:hidden">
                    <button
                        type="button"
                        onClick={() => setShowRoomUtil(v => !v)}
                        className="text-[11px] font-semibold text-slate-500 hover:text-violet-600 dark:hover:text-violet-400 flex items-center gap-1.5 mb-1.5 transition-colors"
                    >
                        <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showRoomUtil ? "rotate-90" : ""}`} />
                        Room Utilization ({roomUtil.length} rooms)
                    </button>
                    {showRoomUtil && (
                        <div className="flex flex-wrap gap-3 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm animate-in fade-in duration-200">
                            {roomUtil.map(({ room, used, total, pct }) => (
                                <div key={room} className="flex flex-col gap-1 min-w-[90px]">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300 truncate">{room}</span>
                                        <span className={`text-[10px] font-bold ml-1 ${pct >= 80 ? "text-red-500" : pct >= 50 ? "text-amber-500" : "text-emerald-500"}`}>{pct}%</span>
                                    </div>
                                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all ${pct >= 80 ? "bg-red-500" : pct >= 50 ? "bg-amber-500" : "bg-emerald-500"}`}
                                            style={{ width: `${Math.min(100, pct)}%` }}
                                        />
                                    </div>
                                    <span className="text-[9px] text-slate-400">{used}/{total} slots</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            <div
                ref={gridRef}
                className={`flex-1 min-h-0 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-sm relative print:overflow-visible print:border-none print:shadow-none print:w-full ${isFullscreen ? "p-4 rounded-none border-none" : ""}`}
            >
                {isLoading ? (
                    <div className="w-full h-full flex flex-col items-center justify-center space-y-4 min-h-[400px]">
                        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                        <p className="text-sm text-slate-500 font-medium">Loading Master Timetable...</p>
                    </div>
                ) : slots.length === 0 ? (
                    <div className="w-full h-full flex flex-col items-center justify-center space-y-4 min-h-[400px]">
                        <div className="w-16 h-16 bg-slate-100 dark:bg-slate-900 rounded-full flex items-center justify-center">
                            <CalendarDays className="w-8 h-8 text-slate-400" />
                        </div>
                        <div className="text-center">
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">No Timetable Generated</h3>
                            <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">Go to the Overview dashboard and click &quot;Generate Timetable&quot; to populate this view.</p>
                        </div>
                    </div>
                ) : (
                    <table className="w-full min-w-[900px] border-collapse table-fixed print:text-[8pt] print:min-w-0">
                        <colgroup>
                            <col style={{ width: "80px" }} />
                            {times.map(t => <col key={t} />)}
                        </colgroup>

                        <thead>
                            <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                                <th className="sticky left-0 z-30 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-2 text-center text-xs font-medium text-slate-500 print:static">
                                    Day / Time
                                </th>
                                {times.map(time => {
                                    const nonLunchDays = days.filter(d => !isLunchTime(d, time));
                                    const occupied = nonLunchDays.filter(d =>
                                        visibleSlots.some(s => s.day === d && s.time === time)
                                    ).length;
                                    const pct = nonLunchDays.length ? Math.round((occupied / nonLunchDays.length) * 100) : 0;
                                    const color = pct >= 80 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                                        : pct >= 40 ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                                            : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400";
                                    return (
                                        <th key={time} className="border-r border-slate-200 dark:border-slate-800 p-2 text-center text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                            <div>{mapMilitaryTo12Hour(time)}</div>
                                            <span className={`inline-block mt-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${color}`}>{pct}%</span>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>

                        <tbody>
                            {days.map((day) => (
                                <tr key={day} className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-colors group">
                                    <td className="sticky left-0 z-10 bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 p-2 text-center font-bold text-sm text-slate-900 dark:text-slate-100 group-hover:bg-slate-50 dark:group-hover:bg-slate-900/80 transition-colors shadow-[1px_0_4px_rgba(0,0,0,0.03)] print:static">
                                        {day}
                                    </td>

                                    {times.map(time => {
                                        if (isLunchTime(day, time)) {
                                            return (
                                                <td key={time} className="border-r border-slate-100 dark:border-slate-800/50 p-2 bg-slate-50 dark:bg-slate-900/40 text-center align-middle">
                                                    <span className="text-xs text-slate-400 dark:text-slate-600 font-medium italic">Lunch Break</span>
                                                </td>
                                            );
                                        }

                                        const activeSlots = visibleSlots.filter(s => s.day === day && s.time === time);
                                        if (activeSlots.length === 0) {
                                            return (
                                                <td key={time} className="border-r border-slate-100 dark:border-slate-800/50 p-1.5 align-top">
                                                    <div className="min-h-[60px]" />
                                                </td>
                                            );
                                        }

                                        return (
                                            <td key={time} className="border-r border-slate-100 dark:border-slate-800/50 p-1.5 align-top">
                                                <div className="flex flex-col gap-1.5">
                                                    {activeSlots.map((slot, i) => (
                                                        <SlotCard
                                                            key={`${slot.workload_id ?? slot.subject}-${slot.room}-${i}`}
                                                            slot={slot}
                                                            isPinned={pinnedClasses.includes(makePinKey(slot))}
                                                            sub={substitutions[`${slot.day}|${slot.time}|${slot.subject}`]}
                                                            onTogglePin={togglePin}
                                                        />
                                                    ))}
                                                </div>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
