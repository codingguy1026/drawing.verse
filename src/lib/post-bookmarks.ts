import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";

export const BOOKMARK_LIMIT = 100;

export async function bookmarkClient(owner: string) {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || session?.user.id !== owner) throw new Error("Bookmark session changed");

  // Pin the token to the account that initiated this operation.
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { accessToken: async () => session.access_token }
  );
}

export async function listBookmarks(client: Awaited<ReturnType<typeof bookmarkClient>>, owner: string) {
  const ids: string[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("post_bookmarks")
      .select("post_id::text").eq("user_id", owner)
      .order("created_at", { ascending: false }).order("post_id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    ids.push(...data.map(row => String(row.post_id)));
    if (data.length < pageSize) return ids;
  }
}

export async function saveBookmark(client: Awaited<ReturnType<typeof bookmarkClient>>, id: string) {
  const { error } = await client.from("post_bookmarks").insert({ post_id: id });
  if (error && error.code !== "23505") throw error;
}

export function legacyBookmarks(key: string): string[] {
  const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(raw)) throw new Error("Invalid local bookmarks");
  return [...new Set(raw.filter((id): id is string =>
    typeof id === "string" && /^[1-9][0-9]{0,18}$/.test(id) &&
    (id.length < 19 || id <= "9223372036854775807")
  ))];
}
