"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type RecentUniverse = { id: string | number; slug: string; name: string; description: string | null; subscriber_count?: number | null };

export default function RecentUniverseCards({ popular = false }: { popular?: boolean }) {
  const [items, setItems] = useState<RecentUniverse[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error } = await supabase
        .from("universes")
        .select(popular ? "id, slug, name, description, subscriber_count" : "id, slug, name, description")
        .eq("visibility", "public")
        .eq("moderation_status", "active")
        .is("parent_slug", null)
        .order(popular ? "subscriber_count" : "created_at", { ascending: false, nullsFirst: false })
        .order("id", { ascending: true })
        .limit(3)
        .overrideTypes<RecentUniverse[], { merge: false }>();
      if (!active) return;
      if (error) {
        setStatus("error");
        return;
      }
      setItems((data ?? []).filter((item) => Boolean(item.slug)));
      setStatus("ready");
    }
    void load();
    return () => { active = false; };
  }, [popular]);

  if (status === "loading") return <p role="status" className="text-sm text-slate-500">{popular ? "인기 유니버스를 불러오는 중…" : "최근 세계관을 불러오는 중…"}</p>;
  if (status === "error") return <p role="alert" className="text-sm text-slate-500">목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>;
  if (items.length === 0) return <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">아직 표시할 공개 유니버스가 없습니다.</p>;

  return <div className={popular ? "mt-4 grid gap-3 sm:grid-cols-3" : "grid gap-3 sm:grid-cols-2 xl:grid-cols-3"}>
    {items.map((item) => <Link key={item.id} href={`/universe/${encodeURIComponent(item.slug)}`}
      className="min-w-0 rounded-xl border border-slate-200 p-4 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 dark:border-slate-700 dark:hover:bg-slate-800">
      <h3 className="truncate font-semibold">{item.name}</h3>
      {popular && <p className="mt-1 text-xs text-slate-500">{Number(item.subscriber_count ?? 0).toLocaleString("ko-KR")}명 구독</p>}
      <p className="mt-2 line-clamp-3 text-sm text-slate-500 dark:text-slate-400">{item.description || "소개가 아직 없습니다."}</p>
    </Link>)}
  </div>;
}
