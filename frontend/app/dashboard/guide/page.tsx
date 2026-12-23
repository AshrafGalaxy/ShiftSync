"use client";

import { useState, useSyncExternalStore } from "react";
import { BookOpen, Key, AlertTriangle, TableProperties, Workflow, CheckCircle2, Rocket, ArrowRight, Building, Users, Database, Cpu, Eye, Settings } from "lucide-react";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import Link from "next/link";

const STEPS = [
    { icon: Settings, title: "1. Configure Institution", desc: "Set your working days, time slots, and lunch break in Settings.", href: "/dashboard/settings" },
    { icon: Building, title: "2. Add Rooms", desc: "Register classrooms and labs with capacity and tags (e.g. Projector, Linux_Lab).", href: "/dashboard/manage" },
    { icon: Users, title: "3. Add Faculty", desc: "Invite faculty members and configure their shift hours and max load.", href: "/dashboard/manage" },
    { icon: Database, title: "4. Define Workloads", desc: "Assign subjects to faculty -- set type, hours, batches, and required room tags.", href: "/dashboard/manage" },
    { icon: Cpu, title: "5. Generate Timetable", desc: "Run the Solver Engine from the Overview dashboard and review live logs.", href: "/dashboard" },
    { icon: Eye, title: "6. Review & Export", desc: "View the Master Timetable, filter by faculty or batch, and export to Excel or iCal.", href: "/dashboard/timetable" },
];

const LS_KEY = "shiftsync_guide_completed";

export default function GuidePage() {
    const [completed, setCompleted] = useState<number[]>(() => {
        if (typeof window === "undefined") return [];
        try {
            const stored = JSON.parse(localStorage.getItem(LS_KEY) ?? "[]");
            return Array.isArray(stored) ? stored : [];
        } catch {
            return [];
        }
    });
    const mounted = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false
    );

    const toggle = (e: React.MouseEvent, idx: number) => {
        e.preventDefault();
        e.stopPropagation();
        const next = completed.includes(idx) ? completed.filter(i => i !== idx) : [...completed, idx];
        setCompleted(next);
        localStorage.setItem(LS_KEY, JSON.stringify(next));
    };

    const pct = Math.round((completed.length / STEPS.length) * 100);

    return (
        <div className="mx-auto max-w-5xl space-y-8 pb-12">
            <div>
                <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight">
                    <BookOpen className="text-muted-foreground size-5" />
                    Documentation &amp; Guide
                </h1>
                <p className="text-muted-foreground mt-1 text-sm">
                    Everything you need to go from zero to a fully generated timetable.
                </p>
            </div>

            {/* Quick Start */}
            <div>
                <div className="mb-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                        <Rocket className="text-muted-foreground size-4" />
                        <h2 className="text-base font-semibold tracking-tight">Quick Start — 6 Steps</h2>
                    </div>
                    {mounted && (
                        <div className="flex items-center gap-3">
                            <Progress value={pct} className="h-1.5 w-28" />
                            <span className="text-muted-foreground font-mono text-xs tabular-nums">{completed.length}/{STEPS.length}</span>
                            {completed.length > 0 && (
                                <button type="button" onClick={() => { setCompleted([]); localStorage.removeItem(LS_KEY); }} className="text-muted-foreground hover:text-destructive text-xs transition-colors">Reset</button>
                            )}
                        </div>
                    )}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {STEPS.map((step, i) => {
                        const done = completed.includes(i);
                        const Icon = step.icon;
                        return (
                            <Link href={step.href} key={i}>
                                <div className={`group relative flex h-full cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-colors ${done ? "bg-muted/30 border-border" : "bg-card hover:bg-muted/20"}`}>
                                    <div className="flex items-start justify-between">
                                        <div className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg border">
                                            {done ? <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" /> : <Icon className="size-4" />}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={(e) => toggle(e, i)}
                                            aria-label={done ? "Mark step incomplete" : "Mark step complete"}
                                            className={`flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${done ? "bg-primary border-primary text-primary-foreground" : "border-border hover:border-foreground"}`}
                                            title={done ? "Mark incomplete" : "Mark complete"}
                                        >
                                            {done && <CheckCircle2 className="size-3" />}
                                        </button>
                                    </div>
                                    <div>
                                        <p className={`text-sm font-medium ${done ? "text-muted-foreground line-through" : ""}`}>{step.title}</p>
                                        <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">{step.desc}</p>
                                    </div>
                                    {!done && (
                                        <div className="text-muted-foreground group-hover:text-foreground mt-auto flex items-center gap-1 text-xs font-medium transition-colors">
                                            Open <ArrowRight className="size-3" />
                                        </div>
                                    )}
                                </div>
                            </Link>
                        );
                    })}
                </div>
                {mounted && pct === 100 && (
                    <div className="bg-muted/30 mt-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium">
                        <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" /> All steps complete — you are ready to generate.
                    </div>
                )}
            </div>

            <Card className="border-destructive/30 bg-destructive/5 shadow-xs">
                <CardHeader>
                    <CardTitle className="text-destructive flex items-center gap-2 text-base font-semibold">
                        <AlertTriangle className="size-4" />
                        Critical Requirements for Sub-Batches
                    </CardTitle>
                    <CardDescription>
                        Follow strict naming conventions to prevent Labs and Theory classes from clashing.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                    <p className="text-muted-foreground leading-relaxed">
                        The solver uses a <strong className="text-foreground">Substring Mapping Heuristic</strong> to link Batches (Practical/Tutorial) to their Parent Divisions (Theory). If a Parent Division is scheduled for a Theory class, the solver blocks all child batches from Labs at that exact same time.
                    </p>
                    <div className="bg-background rounded-lg border p-4">
                        <ul className="space-y-3">
                            <li>
                                <strong className="text-destructive block text-xs">Incorrect Naming</strong>
                                <p className="text-muted-foreground mt-1 text-xs">
                                    Parent: <code className="font-mono text-foreground">SY-CSDS-A</code> &nbsp;·&nbsp; Child: <code className="font-mono text-foreground">B1</code>
                                </p>
                                <p className="text-muted-foreground mt-0.5 text-xs">The solver cannot link B1 to SY-CSDS-A and they may clash.</p>
                            </li>
                            <li className="border-t pt-3">
                                <strong className="block text-xs text-emerald-600 dark:text-emerald-400">Correct Naming</strong>
                                <p className="text-muted-foreground mt-1 text-xs">
                                    Parent: <code className="font-mono text-foreground">SY-CSDS-A</code> &nbsp;·&nbsp; Child: <code className="font-mono text-foreground">SY-CSDS-A-B1</code> or <code className="font-mono text-foreground">SY-CSDS-A (B1)</code>
                                </p>
                                <p className="text-muted-foreground mt-0.5 text-xs">Whole-token boundaries match child batches to their parent division.</p>
                            </li>
                        </ul>
                    </div>
                </CardContent>
            </Card>

            <Card className="shadow-xs">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base font-semibold">
                        <TableProperties className="text-muted-foreground size-4" />
                        CSV Upload Standards
                    </CardTitle>
                </CardHeader>
                <CardContent className="text-muted-foreground space-y-3 text-sm">
                    <p>When mass-importing data via CSV on the Overview page, follow these formatting rules:</p>
                    <ul className="list-disc space-y-2 pl-5">
                        <li><strong className="text-foreground">Arrays &amp; Lists:</strong> Separate multi-value fields (<code className="font-mono">tags</code>, <code className="font-mono">required_room_tags</code>, <code className="font-mono">target_groups</code>) with semicolons <code className="font-mono">;</code>.</li>
                        <li><strong className="text-foreground">Tags:</strong> Ensure room tags exactly match required tags on faculty workloads.</li>
                        <li><strong className="text-foreground">Empty Fields:</strong> Leave empty cells blank to convert them to empty arrays or defaults.</li>
                    </ul>
                </CardContent>
            </Card>

            <div className="space-y-4">
                <h2 className="flex items-center gap-2 border-b pb-2 text-lg font-semibold tracking-tight">
                    <Workflow className="text-muted-foreground size-4" />
                    Active Solver Constraints
                </h2>

                <Accordion type="single" collapsible className="bg-card w-full rounded-xl border shadow-xs">
                    <AccordionItem value="item-1">
                        <AccordionTrigger className="px-4 hover:no-underline">
                            <div className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />Lab Continuity (Consecutive Hours)</div>
                        </AccordionTrigger>
                        <AccordionContent className="text-muted-foreground px-4 pb-4 text-sm">
                            <p>If a Workload is assigned <strong className="text-foreground">Consecutive Hours &gt; 1</strong> (e.g., a 2-hour Lab):</p>
                            <ul className="mt-2 list-disc space-y-1 pl-5">
                                <li>It is scheduled as a single, unbroken block.</li>
                                <li>It stays in the exact same Room with the exact same Faculty member.</li>
                                <li>It cannot span across a lunch break or past the end of the day.</li>
                            </ul>
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="item-2">
                        <AccordionTrigger className="px-4 hover:no-underline">
                            <div className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />Shift &amp; Blocked-Slot Boundaries</div>
                        </AccordionTrigger>
                        <AccordionContent className="text-muted-foreground px-4 pb-4 text-sm">
                            <ul className="list-disc space-y-1 pl-5">
                                <li><strong className="text-foreground">Global Lunch:</strong> No classes are scheduled during lunch slots.</li>
                                <li><strong className="text-foreground">Faculty Shifts:</strong> Professors are scheduled strictly within their shift hours.</li>
                                <li><strong className="text-foreground">Blocked Slots:</strong> Declared unavailable slots are excluded by the solver.</li>
                            </ul>
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="item-3">
                        <AccordionTrigger className="px-4 hover:no-underline">
                            <div className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />Room &amp; Faculty Double Booking Rules</div>
                        </AccordionTrigger>
                        <AccordionContent className="text-muted-foreground px-4 pb-4 text-sm">
                            <ul className="list-disc space-y-1 pl-5">
                                <li>Each faculty member can only teach one class per hour.</li>
                                <li>Each room can only host one event per hour.</li>
                                <li>Multi-hour labs reserve all consecutive hours inside the room.</li>
                            </ul>
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="item-4">
                        <AccordionTrigger className="px-4 hover:no-underline">
                            <div className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />Workload Hours Fulfillment</div>
                        </AccordionTrigger>
                        <AccordionContent className="text-muted-foreground px-4 pb-4 text-sm">
                            <ul className="list-disc space-y-1 pl-5">
                                <li>4 hours of Theory schedules 4 one-hour blocks across the week.</li>
                                <li>4 hours of Lab (2-hr consecutive) schedules 2 two-hour blocks.</li>
                            </ul>
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="item-5" className="border-b-0">
                        <AccordionTrigger className="px-4 hover:no-underline">
                            <div className="flex items-center gap-2 text-sm font-medium"><Key className="text-muted-foreground size-4" />Custom Rules &amp; Pinned Classes</div>
                        </AccordionTrigger>
                        <AccordionContent className="text-muted-foreground px-4 pb-4 text-sm">
                            <ul className="list-disc space-y-1 pl-5">
                                <li><strong className="text-foreground font-mono">FORCE_PIN:</strong> Locks a class, faculty, batch, and room to an exact day and hour.</li>
                                <li><strong className="text-foreground font-mono">RESTRICT_TIME:</strong> Limits subjects to morning or afternoon windows.</li>
                            </ul>
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </div>
        </div>
    );
}
