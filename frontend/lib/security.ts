import { type NextRequest } from "next/server";

const HTML_ESCAPE_MAP: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

export function escapeHtml(value: unknown): string {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export function sanitizeCsvCell(value: unknown): string {
    let text = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(text)) {
        text = `'${text}`;
    }
    return `"${text.replace(/"/g, '""')}"`;
}

export function stripHeaderControlChars(value: string): string {
    return value.replace(/[\r\n]+/g, " ").trim();
}

export function hasHeaderControlChars(value: string): boolean {
    return /[\r\n]/.test(value);
}

export function verifySameOrigin(req: NextRequest): boolean {
    const origin = req.headers.get("origin");
    if (!origin) return true;

    let originUrl: URL;
    try {
        originUrl = new URL(origin);
    } catch {
        return false;
    }

    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (host && originUrl.host === host) {
        return true;
    }

    const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
    if (configuredUrl) {
        try {
            if (originUrl.origin === new URL(configuredUrl).origin) {
                return true;
            }
        } catch {
            // Ignore malformed configured URL
        }
    }

    return false;
}

interface RateBucket {
    count: number;
    resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_RATE_BUCKETS = 5_000;

export function checkRateLimit(
    key: string,
    limit: number,
    windowMs: number,
    now: number = Date.now()
): { ok: boolean; retryAfterSec: number } {
    if (rateBuckets.size > MAX_RATE_BUCKETS) {
        for (const [k, v] of rateBuckets.entries()) {
            if (v.resetAt <= now) rateBuckets.delete(k);
        }
    }

    const current = rateBuckets.get(key);
    if (!current || current.resetAt <= now) {
        rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
        return { ok: true, retryAfterSec: 0 };
    }

    if (current.count >= limit) {
        return {
            ok: false,
            retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
        };
    }

    current.count += 1;
    return { ok: true, retryAfterSec: 0 };
}

export function getBackendApiConfig(): { baseUrl: string; headers: Record<string, string> } {
    const baseUrl = (process.env.BACKEND_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
    const headers: Record<string, string> = {
        "Content-Type": "application/json",
    };
    const token = process.env.INTERNAL_API_SECRET;
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    return { baseUrl, headers };
}

export function getClientIp(req: NextRequest): string {
    const fwd = req.headers.get("x-forwarded-for");
    if (fwd) return fwd.split(",")[0].trim();
    return req.headers.get("x-real-ip") ?? "unknown";
}
