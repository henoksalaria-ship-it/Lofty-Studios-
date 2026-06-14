/**
 * Automated RLS policy tests.
 *
 * Goes through the real PostgREST data path with three JWTs:
 *   - anon                 (publishable key, no user)
 *   - authenticated_user   (signed-in, no role row in user_roles)
 *   - authenticated_owner  (signed-in, owner row in user_roles)
 *
 * For every public table we assert:
 *   - anon cannot SELECT / INSERT / UPDATE / DELETE
 *   - signed-in non-owner cannot write owner-restricted tables, and cannot
 *     even read owner-only tables (employees, payroll_*, shifts, pay_components)
 *   - signed-in owner can SELECT all tables
 *   - user_roles and profiles do not leak other users' rows to a non-owner
 *
 * Run with:  bunx vitest run tests/rls.test.ts
 *       or:  bun test tests/rls.test.ts
 *
 * Requires SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY.
 */
import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL!;
const ANON = process.env.SUPABASE_PUBLISHABLE_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!URL || !ANON || !SERVICE) {
  throw new Error(
    "RLS tests require SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SERVICE_ROLE_KEY",
  );
}

const READ_ALL_OWNER_WRITE = [
  "accounts",
  "ap_bills",
  "app_settings",
  "categories",
  "daily_sales",
  "inventory_items",
  "inventory_movements",
  "transactions",
  "utility_meters",
  "utility_readings",
  "vendors",
] as const;

const OWNER_ONLY = [
  "employees",
  "pay_components",
  "payroll_items",
  "payroll_runs",
  "shifts",
] as const;

const ALL_TABLES = [...READ_ALL_OWNER_WRITE, ...OWNER_ONLY];

const tag = Date.now();
const OWNER_EMAIL = `rls-owner-${tag}@rls-test.local`;
const STAFF_EMAIL = `rls-staff-${tag}@rls-test.local`;
const PASSWORD = `Rls!test-${tag}-pw`;

const admin = createClient(URL, SERVICE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let anonClient!: SupabaseClient;
let userClient!: SupabaseClient;
let ownerClient!: SupabaseClient;
let ownerId = "";
let staffId = "";

function clientWithToken(jwt: string): SupabaseClient {
  return createClient(URL, ANON, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
}

async function createTestUser(email: string): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  return data.user!.id;
}

async function signIn(email: string): Promise<SupabaseClient> {
  const tmp = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await tmp.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return clientWithToken(data.session!.access_token);
}

/** A write is "blocked" iff PostgREST returned an error OR the row count is 0. */
function blocked(res: { error: unknown; data: unknown; count?: number | null }) {
  if (res.error) return true;
  if (Array.isArray(res.data) && res.data.length === 0) return true;
  if (res.count === 0) return true;
  return false;
}

beforeAll(async () => {
  anonClient = createClient(URL, ANON, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  ownerId = await createTestUser(OWNER_EMAIL);
  staffId = await createTestUser(STAFF_EMAIL);

  // Force owner role for owner user; ensure staff user has no role row.
  await admin
    .from("user_roles")
    .upsert({ user_id: ownerId, role: "owner" }, { onConflict: "user_id,role" });
  await admin.from("user_roles").delete().eq("user_id", staffId);

  ownerClient = await signIn(OWNER_EMAIL);
  userClient = await signIn(STAFF_EMAIL);
}, 60_000);

afterAll(async () => {
  try {
    await admin.from("user_roles").delete().in("user_id", [ownerId, staffId]);
  } catch {}
  try {
    if (ownerId) await admin.auth.admin.deleteUser(ownerId);
  } catch {}
  try {
    if (staffId) await admin.auth.admin.deleteUser(staffId);
  } catch {}
});

describe("anon is denied on every public table", () => {
  for (const t of ALL_TABLES) {
    it(`anon cannot read or write ${t}`, async () => {
      const sel = await anonClient.from(t).select("*").limit(1);
      // No anon GRANT/policy -> PostgREST returns either an error or empty data.
      expect(blocked(sel)).toBe(true);

      const ins = await anonClient.from(t).insert({}).select();
      expect(blocked(ins)).toBe(true);

      const upd = await anonClient
        .from(t)
        .update({})
        .neq("id", "00000000-0000-0000-0000-000000000000")
        .select();
      expect(blocked(upd)).toBe(true);

      const del = await anonClient
        .from(t)
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000")
        .select();
      expect(blocked(del)).toBe(true);
    });
  }
});

describe("signed-in non-owner user", () => {
  for (const t of READ_ALL_OWNER_WRITE) {
    it(`can SELECT but cannot INSERT/UPDATE/DELETE ${t}`, async () => {
      const sel = await userClient.from(t).select("*").limit(1);
      expect(sel.error).toBeNull();

      const ins = await userClient.from(t).insert({}).select();
      expect(blocked(ins)).toBe(true);

      const upd = await userClient
        .from(t)
        .update({})
        .neq("id", "00000000-0000-0000-0000-000000000000")
        .select();
      expect(blocked(upd)).toBe(true);

      const del = await userClient
        .from(t)
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000")
        .select();
      expect(blocked(del)).toBe(true);
    });
  }

  for (const t of OWNER_ONLY) {
    it(`cannot read or write owner-only table ${t}`, async () => {
      const sel = await userClient.from(t).select("*").limit(5);
      // Owner-only ALL policy -> RLS filters; non-owner sees zero rows (no error).
      expect(Array.isArray(sel.data) ? sel.data.length : 0).toBe(0);

      const ins = await userClient.from(t).insert({}).select();
      expect(blocked(ins)).toBe(true);

      const upd = await userClient
        .from(t)
        .update({})
        .neq("id", "00000000-0000-0000-0000-000000000000")
        .select();
      expect(blocked(upd)).toBe(true);

      const del = await userClient
        .from(t)
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000")
        .select();
      expect(blocked(del)).toBe(true);
    });
  }

  it("only sees their own user_roles row", async () => {
    const { data, error } = await userClient.from("user_roles").select("user_id");
    expect(error).toBeNull();
    for (const r of data ?? []) expect(r.user_id).toBe(staffId);
  });

  it("cannot read the owner's profile row", async () => {
    const { data } = await userClient.from("profiles").select("id").eq("id", ownerId);
    expect((data ?? []).length).toBe(0);
  });
});

describe("signed-in owner can read every table", () => {
  for (const t of ALL_TABLES) {
    it(`owner can SELECT ${t}`, async () => {
      const { error } = await ownerClient.from(t).select("*").limit(1);
      expect(error).toBeNull();
    });
  }

  it("owner can write to user_roles via admin path equivalent (round-trip on app_settings)", async () => {
    const key = `rls_test_${tag}`;
    const ins = await ownerClient
      .from("app_settings")
      .insert({ key, value: { ok: true } })
      .select();
    expect(ins.error).toBeNull();
    const del = await ownerClient.from("app_settings").delete().eq("key", key).select();
    expect(del.error).toBeNull();
  });
});
