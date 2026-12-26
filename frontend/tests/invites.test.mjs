import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  AcceptInviteSchema,
  buildInviteUrl,
  computeInviteExpiresAt,
  computeInviteStatus,
  CreateInviteSchema,
  generateInviteToken,
  hashInviteToken,
} from "../lib/invites.ts";

test("generateInviteToken produces unique URL-safe high-entropy tokens", () => {
  const tokens = new Set();
  for (let i = 0; i < 20; i++) {
    const token = generateInviteToken();
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    tokens.add(token);
  }
  assert.equal(tokens.size, 20);
});

test("hashInviteToken returns deterministic 64-char SHA-256 hex digest", () => {
  const raw = generateInviteToken();
  const h1 = hashInviteToken(raw);
  const h2 = hashInviteToken(raw);
  const expected = createHash("sha256").update(raw, "utf8").digest("hex");

  assert.equal(h1, h2);
  assert.equal(h1, expected);
  assert.match(h1, /^[0-9a-f]{64}$/);
  assert.notEqual(h1, raw);
  assert.notEqual(h1, hashInviteToken(`${raw}x`));
});

test("computeInviteExpiresAt calculates 24h, 7d, and 30d offsets", () => {
  const base = new Date("2026-01-01T00:00:00.000Z");
  assert.equal(computeInviteExpiresAt("24h", base), "2026-01-02T00:00:00.000Z");
  assert.equal(computeInviteExpiresAt("7d", base), "2026-01-08T00:00:00.000Z");
  assert.equal(computeInviteExpiresAt("30d", base), "2026-01-31T00:00:00.000Z");
});

test("computeInviteStatus enforces revoked > expired > exhausted > active", () => {
  const nowMs = Date.parse("2026-06-01T12:00:00.000Z");
  const future = "2026-06-10T12:00:00.000Z";
  const past = "2026-05-30T12:00:00.000Z";
  const exactNow = "2026-06-01T12:00:00.000Z";

  assert.equal(
    computeInviteStatus({ revoked_at: past, expires_at: past, uses_count: 5, max_uses: 5 }, nowMs),
    "revoked"
  );
  assert.equal(
    computeInviteStatus({ revoked_at: null, expires_at: past, uses_count: 5, max_uses: 5 }, nowMs),
    "expired"
  );
  assert.equal(
    computeInviteStatus({ revoked_at: null, expires_at: exactNow, uses_count: 0, max_uses: 1 }, nowMs),
    "expired"
  );
  assert.equal(
    computeInviteStatus({ revoked_at: null, expires_at: future, uses_count: 2, max_uses: 2 }, nowMs),
    "exhausted"
  );
  assert.equal(
    computeInviteStatus({ revoked_at: null, expires_at: future, uses_count: 1, max_uses: 2 }, nowMs),
    "active"
  );
});

test("buildInviteUrl strips trailing slashes and encodes token", () => {
  assert.equal(
    buildInviteUrl("https://shiftsync.example.edu///", "abc_123-XYZ"),
    "https://shiftsync.example.edu/invite/abc_123-XYZ"
  );
  assert.equal(
    buildInviteUrl("http://localhost:3000", "tok/en+1"),
    "http://localhost:3000/invite/tok%2Fen%2B1"
  );
});

test("CreateInviteSchema enforces faculty/student role lock and bounds", () => {
  assert.equal(CreateInviteSchema.safeParse({ role: "faculty" }).success, true);
  assert.equal(
    CreateInviteSchema.safeParse({
      role: "student",
      expiresIn: "30d",
      email: "student@college.edu",
      batchGroup: "CSE-3A",
      maxUses: 1,
    }).success,
    true
  );
  assert.equal(
    CreateInviteSchema.safeParse({ role: "faculty", email: "", batchGroup: "" }).success,
    true
  );

  // Admin role must never be mintable via invite links
  assert.equal(CreateInviteSchema.safeParse({ role: "admin" }).success, false);
  assert.equal(CreateInviteSchema.safeParse({ role: "owner" }).success, false);
  assert.equal(CreateInviteSchema.safeParse({ role: "faculty", email: "not-an-email" }).success, false);
  assert.equal(CreateInviteSchema.safeParse({ role: "faculty", maxUses: 0 }).success, false);
  assert.equal(CreateInviteSchema.safeParse({ role: "faculty", maxUses: 501 }).success, false);
  assert.equal(CreateInviteSchema.safeParse({ role: "faculty", maxUses: 2.5 }).success, false);
  assert.equal(CreateInviteSchema.safeParse({ role: "faculty", expiresIn: "365d" }).success, false);
});

test("AcceptInviteSchema validates token, name, email, and password", () => {
  const validToken = generateInviteToken();
  assert.equal(
    AcceptInviteSchema.safeParse({
      token: validToken,
      fullName: "Dr. Priya Nair",
      email: "priya@college.edu",
      password: "strong-password-123",
    }).success,
    true
  );

  assert.equal(
    AcceptInviteSchema.safeParse({
      token: "too-short",
      fullName: "Dr. Priya Nair",
      email: "priya@college.edu",
      password: "strong-password-123",
    }).success,
    false
  );
  assert.equal(
    AcceptInviteSchema.safeParse({
      token: validToken,
      fullName: "A",
      email: "priya@college.edu",
      password: "strong-password-123",
    }).success,
    false
  );
  assert.equal(
    AcceptInviteSchema.safeParse({
      token: validToken,
      fullName: "Dr. Priya Nair",
      email: "invalid",
      password: "strong-password-123",
    }).success,
    false
  );
  assert.equal(
    AcceptInviteSchema.safeParse({
      token: validToken,
      fullName: "Dr. Priya Nair",
      email: "priya@college.edu",
      password: "short",
    }).success,
    false
  );
});
