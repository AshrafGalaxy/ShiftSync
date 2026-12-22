import { test } from "node:test";
import assert from "node:assert/strict";

// ── Inline mirrors of pure frontend helpers (matches lib/security.ts & views) ──

const HTML_ESCAPE_MAP = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

function sanitizeCsvCell(value) {
    let text = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(text)) {
        text = `'${text}`;
    }
    return `"${text.replace(/"/g, '""')}"`;
}

function stripHeaderControlChars(value) {
    return value.replace(/[\r\n]+/g, " ").trim();
}

function hasHeaderControlChars(value) {
    return /[\r\n]/.test(value);
}

function normaliseWorkloadType(raw) {
    const map = {
        theory: "Theory",
        lab: "Lab",
        practical: "Lab",
        tutorial: "Tutorial",
    };
    return map[String(raw ?? "").trim().toLowerCase()] ?? "Theory";
}

function normaliseDayName(day) {
    const k = String(day ?? "").trim().toLowerCase();
    const map = {
        mon: "Mon", monday: "Mon",
        tue: "Tue", tuesday: "Tue",
        wed: "Wed", wednesday: "Wed",
        thu: "Thu", thursday: "Thu",
        fri: "Fri", friday: "Fri",
        sat: "Sat", saturday: "Sat",
        sun: "Sun", sunday: "Sun",
    };
    return map[k] ?? String(day ?? "").trim();
}

function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesBatchGroup(group, batch) {
    const g = String(group ?? "").trim().toLowerCase();
    const b = String(batch ?? "").trim().toLowerCase();
    if (!g || !b) return false;
    if (g === b) return true;
    const sep = "[\\s\\-_/\\(\\)]";
    const groupInBatch = new RegExp(`(^|${sep})${escapeRegExp(g)}(${sep}|$)`).test(b);
    const batchInGroup = new RegExp(`(^|${sep})${escapeRegExp(b)}(${sep}|$)`).test(g);
    return groupInBatch || batchInGroup;
}

function normalizeLunchMap(rawLunch, activeDays, fallback = 13) {
    const out = {};
    if (rawLunch && typeof rawLunch === "object" && !Array.isArray(rawLunch)) {
        for (const d of activeDays) {
            const val = rawLunch[d];
            out[d] = typeof val === "number" ? val : fallback;
        }
    } else {
        const hour = typeof rawLunch === "number" ? rawLunch : fallback;
        for (const d of activeDays) {
            out[d] = hour;
        }
    }
    return out;
}

// ── Tests ──────────────────────────────────────────────────────────────────────

test("escapeHtml escapes dangerous HTML characters", () => {
    assert.equal(escapeHtml(`<script>alert("x&y'z")</script>`), "&lt;script&gt;alert(&quot;x&amp;y&#39;z&quot;)&lt;/script&gt;");
    assert.equal(escapeHtml(null), "");
    assert.equal(escapeHtml(undefined), "");
});

test("sanitizeCsvCell prefixes formula triggers and doubles quotes", () => {
    assert.equal(sanitizeCsvCell("=CMD|' /C calc'!A0"), `"'=CMD|' /C calc'!A0"`);
    assert.equal(sanitizeCsvCell("+SUM(A1:A2)"), `"'+SUM(A1:A2)"`);
    assert.equal(sanitizeCsvCell("-1+2"), `"'-1+2"`);
    assert.equal(sanitizeCsvCell("@foo"), `"'@foo"`);
    assert.equal(sanitizeCsvCell('Room "A"'), '"Room ""A"""');
});

test("header control character helpers reject CRLF injection", () => {
    assert.equal(hasHeaderControlChars("Hello\r\nBcc: evil@example.com"), true);
    assert.equal(hasHeaderControlChars("Clean Subject"), false);
    assert.equal(stripHeaderControlChars("Line1\r\nLine2"), "Line1 Line2");
});

test("normaliseWorkloadType maps Practical alias to Lab", () => {
    assert.equal(normaliseWorkloadType("practical"), "Lab");
    assert.equal(normaliseWorkloadType("PRACTICAL"), "Lab");
    assert.equal(normaliseWorkloadType("lab"), "Lab");
    assert.equal(normaliseWorkloadType("tutorial"), "Tutorial");
    assert.equal(normaliseWorkloadType("theory"), "Theory");
    assert.equal(normaliseWorkloadType("unknown"), "Theory");
});

test("normaliseDayName normalizes full and abbreviated day names", () => {
    assert.equal(normaliseDayName("Monday"), "Mon");
    assert.equal(normaliseDayName("tuesday"), "Tue");
    assert.equal(normaliseDayName("WED"), "Wed");
    assert.equal(normaliseDayName("Thursday"), "Thu");
    assert.equal(normaliseDayName("Fri"), "Fri");
    assert.equal(normaliseDayName("Saturday"), "Sat");
    assert.equal(normaliseDayName("sun"), "Sun");
});

test("matchesBatchGroup uses boundary-aware hierarchy matching", () => {
    assert.equal(matchesBatchGroup("SY-CS-A", "SY-CS-A"), true);
    assert.equal(matchesBatchGroup("SY-CS-A", "SY-CS-A-B1"), true);
    assert.equal(matchesBatchGroup("SY-CS-A", "SY-CS-A (B2)"), true);
    assert.equal(matchesBatchGroup("SY-CS-A-B1", "SY-CS-A"), true);
    assert.equal(matchesBatchGroup("SY-CS-A", "SY-CS-AB"), false);
    assert.equal(matchesBatchGroup("", "SY-CS-A"), false);
});

test("normalizeLunchMap handles scalar, per-day map, and missing days", () => {
    assert.deepEqual(normalizeLunchMap(12, ["Mon", "Tue"]), { Mon: 12, Tue: 12 });
    assert.deepEqual(normalizeLunchMap({ Mon: 12 }, ["Mon", "Tue"], 13), { Mon: 12, Tue: 13 });
    assert.deepEqual(normalizeLunchMap(null, ["Mon", "Wed"], 13), { Mon: 13, Wed: 13 });
});
