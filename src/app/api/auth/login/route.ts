// src/app/api/auth/login/route.ts
import { NextResponse } from "next/server";
import { createRequestSupabase } from "@/lib/supabase/request";

export async function POST(req: Request) {
  const { email, password } = await req.json();

  // 🔥 여기도 await 필수
  const supabase = await createRequestSupabase();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, message: error.message },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, user: data.user }, { status: 200 });
}
