// src/app/api/auth/logout/route.ts
import { NextResponse } from "next/server";
import { createRequestSupabase } from "@/lib/supabase/request";

export async function POST() {
  const supabase = await createRequestSupabase();
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
