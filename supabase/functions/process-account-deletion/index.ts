// VUDesk account deletion processor.
// Deploy as a Supabase Edge Function named "process-account-deletion".
// Required secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// ACCOUNT_DELETION_PROCESSOR_SECRET.
// Invoke only from a trusted scheduler/operator with
// Authorization: Bearer <ACCOUNT_DELETION_PROCESSOR_SECRET>.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://vudesk.pages.dev",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function removeUserStorage(
  admin: ReturnType<typeof createClient>,
  bucket: string,
  userId: string,
) {
  const storage = admin.storage.from(bucket);
  const paths: string[] = [];

  async function walk(prefix: string, depth: number): Promise<void> {
    if (depth > 4) throw new Error("Storage folder nesting exceeded safety limit.");
    let offset = 0;
    const pageSize = 500;

    while (true) {
      const { data, error } = await storage.list(prefix, {
        limit: pageSize,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw new Error(`Storage listing failed for ${bucket}: ${error.message}`);
      const entries = data ?? [];
      for (const entry of entries) {
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.id === null) await walk(path, depth + 1);
        else paths.push(path);
      }
      if (entries.length < pageSize) break;
      offset += entries.length;
    }
  }

  await walk(userId, 0);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await storage.remove(paths.slice(i, i + 100));
    if (error) throw new Error(`Storage removal failed for ${bucket}: ${error.message}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const expectedSecret = Deno.env.get("ACCOUNT_DELETION_PROCESSOR_SECRET")?.trim();
  const dedicatedSecret = req.headers.get("x-account-deletion-secret")?.trim();
  const authorizationSecret = req.headers.get("Authorization")?.replace(/^Bearer\\s+/i, "").trim();
  const suppliedSecret = dedicatedSecret || authorizationSecret;
  if (!expectedSecret || !suppliedSecret || suppliedSecret !== expectedSecret) {
    console.warn("Account deletion processor rejected authentication.", {
      secretConfigured: Boolean(expectedSecret),
      dedicatedHeaderProvided: Boolean(dedicatedSecret),
      authorizationHeaderProvided: Boolean(authorizationSecret),
    });
    return json({ error: "Unauthorized." }, 401);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Processor configuration is incomplete." }, 500);

  let requestBody: { requestId?: unknown };
  try {
    requestBody = await req.json();
  } catch {
    return json({ error: "A JSON body containing requestId is required." }, 400);
  }

  const requestIdInput = requestBody?.requestId;
  if (
    typeof requestIdInput !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestIdInput)
  ) {
    return json({ error: "A valid requestId is required." }, 400);
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: queued, error: queueError } = await admin
    .from("account_deletion_requests")
    .select("id,user_id")
    .eq("id", requestIdInput)
    .in("status", ["requested", "reviewing"])
    .not("user_id", "is", null)
    .maybeSingle();

  if (queueError) return json({ error: "Could not read deletion queue." }, 500);
  if (!queued) return json({ processed: false, message: "No pending deletion requests." });

  const { data: claimed, error: claimError } = await admin
    .from("account_deletion_requests")
    .update({ status: "processing", failure_code: null })
    .eq("id", queued.id)
    .in("status", ["requested", "reviewing"])
    .select("id,user_id")
    .maybeSingle();

  if (claimError) return json({ error: "Could not claim deletion request." }, 500);
  if (!claimed?.user_id) return json({ processed: false, message: "Request was claimed by another worker." });

  const requestId = claimed.id as string;
  const userId = claimed.user_id as string;

  async function fail(code: string, message: string) {
    const { error: recordError } = await admin.from("account_deletion_requests").update({
      status: "failed",
      processed_at: new Date().toISOString(),
      failure_code: code,
    }).eq("id", requestId);

    if (recordError) {
      console.error("Could not record account deletion failure.", recordError);
      return json({
        processed: true,
        status: "failure_recording_failed",
        requestId,
        message: "The processor failed and could not update the request status. The request remains in processing and requires operator inspection.",
      }, 500);
    }

    return json({ processed: true, status: "failed", requestId, message }, 500);
  }

  try {
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id,account_deleted_at")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      console.error("Account deletion profile lookup query failed.", {
        code: profileError.code,
        message: profileError.message,
        details: profileError.details,
        hint: profileError.hint,
      });
      return await fail("profile_query_failed", "The profile query failed. Check the Edge Function logs for the database error.");
    }
    if (!profile) {
      console.error("Account deletion profile lookup returned no row.", { userId });
      return await fail("profile_not_found", "No matching profile row was returned for this Auth user.");
    }

    // Remove only user-owned media. Conversation history and its legacy shared
    // message-media bucket are deliberately retained.
    for (const bucket of ["profile-media", "portfolio-media", "application-media"]) {
      await removeUserStorage(admin, bucket, userId);
    }

    // Stop new public work while retaining historical jobs, applications,
    // commissions, payments, conversations and moderation evidence.
    const { error: jobsError } = await admin.from("jobs")
      .update({ status: "closed" }).eq("poster_id", userId).neq("status", "closed");
    if (jobsError) return await fail("jobs_archive_failed", "Could not close the account's open job posts.");

    const { error: listingsError } = await admin.from("commission_listings")
      .update({ status: "archived" }).eq("creator_id", userId).neq("status", "archived");
    if (listingsError) return await fail("listings_archive_failed", "Could not archive the account's commission listings.");

    const anonymizedUsername = `deleted-${userId.replaceAll("-", "").slice(0, 16)}`;
    const { error: anonymizeError } = await admin.from("profiles").update({
      display_name: "Deleted user",
      imvu_username: anonymizedUsername,
      avatar_url: null,
      banner_url: null,
      bio: null,
      specialties: [],
      services: [],
      profile_visibility: "hidden",
      availability: "unavailable",
      account_deleted_at: profile.account_deleted_at ?? new Date().toISOString(),
    }).eq("id", userId);
    if (anonymizeError) return await fail("profile_anonymization_failed", "Could not anonymize the account profile.");

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) return await fail("auth_deletion_failed", "The profile was anonymized, but Auth account deletion failed. A trusted operator must retry.");

    const { error: completeError } = await admin.from("account_deletion_requests").update({
      status: "completed",
      processed_at: new Date().toISOString(),
      failure_code: null,
    }).eq("id", requestId);
    if (completeError) {
      // Auth deletion has already succeeded. The request row remains available
      // because user_id uses ON DELETE SET NULL; reconcile it manually.
      return json({ processed: true, status: "auth_deleted_completion_update_failed", requestId }, 500);
    }

    return json({ processed: true, status: "completed", requestId });
  } catch (error) {
    console.error("Unexpected account deletion processor error.", error);
    return await fail("processor_error", "An unexpected processor error occurred. Check the Edge Function logs.");
  }
});