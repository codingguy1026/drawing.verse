import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function GET(request: Request) {
    const { searchParams, origin: requestOrigin } = new URL(request.url);
    const internal = new URL(requestOrigin).hostname;
    const origin = ["0.0.0.0", "localhost", "127.0.0.1"].includes(internal)
        ? "https://4d1d0bd93173165ab06c4c0fd962f67b.preview.bl.run"
        : requestOrigin;
    const code = searchParams.get("code");
    const candidate = searchParams.get("next") ?? "/";
    const next = candidate.startsWith("/") && !candidate.startsWith("//") && !candidate.includes("\\") && new URL(candidate, origin).origin === origin ? candidate : "/";

    if (code) {
        const cookieStore = await cookies();

        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
            {
                cookies: {
                    getAll() {
                        return cookieStore.getAll();
                    },
                    setAll(cookiesToSet) {
                        cookiesToSet.forEach(({ name, value, options }) => {
                            cookieStore.set(name, value, options);
                        });
                    },
                },
            }
        );

        const { error } = await supabase.auth.exchangeCodeForSession(code);

        if (!error) {
            return NextResponse.redirect(`${origin}${next}`);
        }
    }

    return NextResponse.redirect(`${origin}/login?error=auth`);
}