"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Owner = { owner_id: string | null };
type Creator = { id: string; display_name: string | null; nickname: string | null };

export default function FeaturedCreatorCards() {
  const [items, setItems] = useState<Creator[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data: universes, error } = await supabase.from("universes")
          .select("owner_id").eq("visibility", "public").eq("moderation_status", "active")
          .is("parent_slug", null).order("created_at", { ascending: false })
          .order("id", { ascending: true }).limit(30)
          .overrideTypes<Owner[], { merge: false }>();
        if (error) throw error;
        const ids = [...new Set((universes ?? []).map(row => row.owner_id).filter((id): id is string => Boolean(id)))];
        if (!active) return;
        if (ids.length === 0) { setStatus("ready"); return; }
        const { data: profiles, error: profileError } = await supabase.from("profiles")
          .select("id,display_name,nickname").in("id", ids)
          .overrideTypes<Creator[], { merge: false }>();
        if (profileError) throw profileError;
        if (!active) return;
        const byId = new Map((profiles ?? []).map(profile => [profile.id, profile]));
        setItems(ids.flatMap(id => {
          const profile = byId.get(id);
          return profile && (profile.display_name?.trim() || profile.nickname?.trim()) ? [profile] : [];
        }).slice(0, 3));
        setStatus("ready");
      } catch {
        if (active) setStatus("error");
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  if (status === "loading") return <p role="status" className="text-sm text-slate-500">창작자를 불러오는 중…</p>;
  if (status === "error") return <p role="alert" className="text-sm text-slate-500">창작자 목록을 불러오지 못했습니다.</p>;
  if (!items.length) return <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">아직 표시할 창작자가 없습니다.</p>;

  return <div className="grid gap-3 sm:grid-cols-3">
    {items.map(item => <Link key={item.id} href={`/users/${encodeURIComponent(item.id)}`}
      className="min-w-0 rounded-xl border border-slate-200 p-4 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 dark:border-slate-700 dark:hover:bg-slate-800">
      <h3 className="break-words font-semibold">{item.display_name?.trim() || item.nickname?.trim()}</h3>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">공개 세계관 창작자 · 프로필 보기</p>
    </Link>)}
  </div>;
}
