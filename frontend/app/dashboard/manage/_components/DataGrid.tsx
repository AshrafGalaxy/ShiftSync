"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { Search, Trash2, Edit2, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface Column<T> {
    key: string;
    header: string;
    render: (row: T) => React.ReactNode;
    width?: string;
}

interface DataGridProps<T extends { id: string }> {
    data: T[];
    columns: Column<T>[];
    onDelete: (id: string) => Promise<void>;
    onEdit: (row: T) => void;
    searchKeys: (keyof T)[];
    emptyMessage?: string;
    pageSize?: number;
    customActions?: (row: T) => React.ReactNode;
}

export function DataGrid<T extends { id: string }>({
    data,
    columns,
    onDelete,
    onEdit,
    searchKeys,
    emptyMessage = "No records found.",
    pageSize = 12,
    customActions,
}: DataGridProps<T>) {
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    }, []);

    const filtered = useMemo(() => {
        if (!search.trim()) return data;
        const q = search.toLowerCase();
        return data.filter((row) =>
            searchKeys.some((key) => {
                const val = row[key];
                if (typeof val === "string") return val.toLowerCase().includes(q);
                if (Array.isArray(val)) return val.join(" ").toLowerCase().includes(q);
                return false;
            })
        );
    }, [data, search, searchKeys]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    const handleDeleteClick = (id: string) => {
        if (confirmDeleteId === id) {
            void handleDeleteConfirm(id);
        } else {
            setConfirmDeleteId(id);
            if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
            confirmTimerRef.current = setTimeout(() => setConfirmDeleteId(null), 4000);
        }
    };

    const handleDeleteConfirm = async (id: string) => {
        if (confirmTimerRef.current) {
            clearTimeout(confirmTimerRef.current);
            confirmTimerRef.current = null;
        }
        setDeletingId(id);
        setConfirmDeleteId(null);
        await onDelete(id);
        setDeletingId(null);
    };

    return (
        <div className="rounded-xl border bg-card shadow-xs overflow-hidden">
            {/* Search Bar */}
            <div className="p-4 border-b">
                <div className="relative max-w-sm">
                    <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                    <Input
                        placeholder="Search records..."
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                        className="pl-9 h-9"
                    />
                </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b bg-muted/50">
                            {columns.map((col) => (
                                <th
                                    key={col.key}
                                    className={`text-left px-4 py-3 text-xs font-medium text-muted-foreground ${col.width ?? ""}`}
                                >
                                    {col.header}
                                </th>
                            ))}
                            <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground w-28">
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {paginated.length === 0 ? (
                            <tr>
                                <td colSpan={columns.length + 1} className="py-16 text-center text-muted-foreground text-sm">
                                    {search ? `No results for "${search}"` : emptyMessage}
                                </td>
                            </tr>
                        ) : (
                            paginated.map((row) => {
                                const isDeleting = deletingId === row.id;
                                const isConfirming = confirmDeleteId === row.id;
                                return (
                                    <tr
                                        key={row.id}
                                        className={`group transition-colors ${isDeleting ? "opacity-40" : "hover:bg-muted/30"}`}
                                    >
                                        {columns.map((col) => (
                                            <td key={col.key} className="px-4 py-3">
                                                {col.render(row)}
                                            </td>
                                        ))}
                                        <td className="px-4 py-3">
                                            {customActions ? (
                                                customActions(row)
                                            ) : (
                                            <div className="flex items-center justify-end gap-1">
                                                {isConfirming ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-xs text-destructive font-medium whitespace-nowrap">Sure?</span>
                                                        <Button size="sm" variant="destructive" className="h-7 text-xs px-2" onClick={() => handleDeleteConfirm(row.id)}>Yes</Button>
                                                        <Button size="sm" variant="ghost" className="h-7 text-xs px-2" onClick={() => setConfirmDeleteId(null)}>No</Button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <Button size="sm" variant="ghost" aria-label="Edit record" className="h-7 w-7 p-0 opacity-70 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity text-muted-foreground hover:text-foreground" onClick={() => onEdit(row)} disabled={isDeleting} title="Edit record"><Edit2 className="size-3.5" /></Button>
                                                        <Button size="sm" variant="ghost" aria-label="Delete record" className="h-7 w-7 p-0 opacity-70 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity text-muted-foreground hover:text-destructive" onClick={() => handleDeleteClick(row.id)} disabled={isDeleting} title="Delete record">
                                                            {isDeleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                                                        </Button>
                                                    </>
                                                )}
                                            </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            {filtered.length > pageSize && (
                <div className="px-4 py-3 border-t flex items-center justify-between text-xs text-muted-foreground">
                    <span className="tabular-nums">Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}</span>
                    <div className="flex items-center gap-1">
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 p-0"
                            aria-label="Previous page"
                            onClick={() => setPage(() => Math.max(1, safePage - 1))}
                            disabled={safePage === 1}
                        >
                            <ChevronLeft className="size-4" />
                        </Button>
                        <span className="px-2 font-medium text-foreground tabular-nums">{safePage} / {totalPages}</span>
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 p-0"
                            aria-label="Next page"
                            onClick={() => setPage(() => Math.min(totalPages, safePage + 1))}
                            disabled={safePage === totalPages}
                        >
                            <ChevronRight className="size-4" />
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
