import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  CalendarDays,
  Map,
  History,
  BookOpen,
  Settings,
  Users,
  GraduationCap,
  Database,
} from "lucide-react";

export type UserRole = "admin" | "faculty" | "student" | "user";

export interface NavItem {
  id: string;
  title: string;
  url: string;
  icon: LucideIcon;
  roles: readonly UserRole[];
  kbd?: string;
}

export interface NavGroup {
  label: string;
  roles?: readonly UserRole[];
  items: readonly NavItem[];
}

export const SIDEBAR_NAV_GROUPS: readonly NavGroup[] = [
  {
    label: "Generate",
    items: [
      {
        id: "overview",
        title: "Overview",
        url: "/dashboard",
        icon: LayoutDashboard,
        roles: ["admin"],
        kbd: "1",
      },
      {
        id: "timetable",
        title: "Master Timetable",
        url: "/dashboard/timetable",
        icon: CalendarDays,
        roles: ["admin", "faculty"],
        kbd: "2",
      },
      {
        id: "student",
        title: "My Schedule",
        url: "/dashboard/student",
        icon: GraduationCap,
        roles: ["student"],
      },
    ],
  },
  {
    label: "Analyze",
    roles: ["admin"],
    items: [
      {
        id: "resources",
        title: "Resource Heatmap",
        url: "/dashboard/resources",
        icon: Map,
        roles: ["admin"],
        kbd: "3",
      },
      {
        id: "history",
        title: "Generation History",
        url: "/dashboard/history",
        icon: History,
        roles: ["admin"],
        kbd: "4",
      },
    ],
  },
  {
    label: "Manage",
    roles: ["admin", "faculty"],
    items: [
      {
        id: "manage",
        title: "Data Manager",
        url: "/dashboard/manage",
        icon: Database,
        roles: ["admin"],
        kbd: "5",
      },
      {
        id: "faculty",
        title: "Faculty",
        url: "/dashboard/faculty",
        icon: Users,
        roles: ["admin", "faculty"],
        kbd: "6",
      },
    ],
  },
  {
    label: "System",
    items: [
      {
        id: "guide",
        title: "Documentation",
        url: "/dashboard/guide",
        icon: BookOpen,
        roles: ["admin", "faculty", "student"],
      },
      {
        id: "settings",
        title: "Settings",
        url: "/dashboard/settings",
        icon: Settings,
        roles: ["admin", "faculty", "student"],
      },
    ],
  },
];

export const PAGE_META_MAP: Record<string, { title: string; sub: string }> = {
  "/dashboard": { title: "Overview", sub: "Solver engine, data ingestion & system health" },
  "/dashboard/timetable": { title: "Master Timetable", sub: "View and export the generated schedule" },
  "/dashboard/student": { title: "My Schedule", sub: "Your batch timetable" },
  "/dashboard/resources": { title: "Resource Heatmap", sub: "Room and faculty utilisation analysis" },
  "/dashboard/history": { title: "Generation History", sub: "All past timetable runs and results" },
  "/dashboard/faculty": { title: "Faculty", sub: "Faculty profiles and workload overview" },
  "/dashboard/manage": { title: "Data Manager", sub: "Bulk edit rooms, faculty and workloads" },
  "/dashboard/guide": { title: "Documentation", sub: "How to use ShiftSync effectively" },
  "/dashboard/settings": { title: "Settings", sub: "Account and institution preferences" },
};

export const ADMIN_ONLY_ROUTES = [
  "/dashboard/resources",
  "/dashboard/history",
  "/dashboard/manage",
] as const;

export function isAdminOnlyRoute(pathname: string): boolean {
  if (pathname === "/dashboard") return true;
  return ADMIN_ONLY_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

export function getHomeHrefForRole(role: string): string {
  if (role === "faculty") return "/dashboard/faculty";
  if (role === "student") return "/dashboard/student";
  return "/dashboard";
}
