"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, Heart, MessageCircle, Sparkles, Trophy } from "lucide-react";

import { supabase } from "@/lib/supabase/client";
import type { NotificationItem } from "@/components/Notifications/NotificationPanel";

const icons = { comment: MessageCircle, like: Heart, subscription: Sparkles, achievement: Trophy };

export default function NotificationsPageContent({ preview = false }: { preview?: boolean }) {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let version = 0;
    async function load() {
      const request = ++version;
      setLoading(true);
      setItems([]);
      setUserId(null);
      setError("");
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!active || request !== version) return;
      if (!user || authError) {
        setLoading(false);
        return;
      }
      const { data, error } = await supabase.from("notifications")
        .select("id,type,title,message,href,read,created_at")
        .eq("user_id", user.id).order("created_at", { ascending: false }).limit(30);
      if (!active || request !== version) return;
      setUserId(user.id);
      if (error) setError("알림을 불러오지 못했습니다.");
      else setItems((data ?? []) as NotificationItem[]);
      setLoading(false);
    }
    void load();
    let timer: ReturnType<typeof setTimeout>;
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      ++version;
      setItems([]);
      setUserId(null);
      setLoading(true);
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 0);
    });
    return () => { active = false; clearTimeout(timer); listener.subscription.unsubscribe(); };
  }, []);

  async function markRead(ids: number[]) {
    if (!userId || busy || !ids.length) return;
    setBusy(true);
    setError("");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.id !== userId) return;
      const { error } = await supabase.from("notifications").update({ read: true })
        .eq("user_id", userId).in("id", ids);
      if (error) setError("읽음 처리에 실패했습니다.");
      else setItems(previous => previous.map(item => ids.includes(item.id) ? { ...item, read: true } : item));
    } catch {
      setError("읽음 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }
  const unread = items.filter(item => !item.read).length;
  const visible = filter === "all" ? items : items.filter(item => !item.read);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <header className="mb-6">
        {preview && <p className="text-xs text-[var(--gc-muted)]">DRAWING VERSE / LAYOUT LAB</p>}
        <h1 className="mt-2 text-2xl font-bold">알림</h1>
        <p className="mt-2 text-sm text-[var(--gc-muted)]">최근 알림 30개를 확인하고 읽음 처리할 수 있습니다.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_14rem]">
        <section aria-label="알림 목록" className="min-w-0 rounded-lg border border-[var(--gc-line)]">
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--gc-line)] p-3">
            {(["all", "unread"] as const).map(value => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
                className={`min-h-11 rounded-md px-3 text-sm ${filter === value ? "bg-[var(--gc-panel-muted)] font-semibold" : ""}`}>
                {value === "all" ? "전체" : "읽지 않음 (" + unread + ")"}
              </button>
            ))}
          </div>
          {error && <p role="alert" className="p-3 text-sm">{error}</p>}
          {loading ? <p role="status" className="p-8 text-center">알림을 불러오는 중...</p> : !userId ? <div className="p-8 text-center text-sm">
            <p>로그인 후 알림을 확인할 수 있습니다.</p>
            <Link href="/login" className="mt-2 inline-flex min-h-11 items-center underline">로그인</Link>
          </div> : visible.length === 0 ? (
            <div role="status" className="p-8 text-center text-sm text-[var(--gc-muted)]">
              <Bell className="mx-auto mb-3 size-6" aria-hidden="true" /> {filter === "unread" ? "읽지 않은 알림이 없습니다." : "알림이 없습니다."}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--gc-line)]">
              {visible.map(({ id, title, message, read, type, created_at }) => {
                const Icon = icons[type] ?? Bell;
                return (
                <li key={id} className="flex flex-wrap items-start gap-3 p-4">
                  <Icon className="mt-1 size-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-sm font-semibold">{title}</h2>
                    <p className="mt-1 break-words text-sm text-[var(--gc-muted)]">{message}</p>
                    <p className="mt-1 text-xs text-[var(--gc-muted)]">{read ? "읽음" : "읽지 않음"} · {new Date(created_at).toLocaleString("ko-KR")}</p>
                  </div>
                  {!read && <button type="button" aria-label={title + " 읽음 처리"} className="min-h-11 rounded-md border border-[var(--gc-line)] px-3 text-xs" disabled={busy || loading} onClick={() => void markRead([id])}>읽음 처리</button>}
                </li>
              ); })}
            </ul>
          )}
        </section>
        <aside className="rounded-lg border border-[var(--gc-line)] p-4">
          <h2 className="font-semibold">알림 요약</h2>
          <p aria-live="polite" className="mt-2 text-sm">전체 {items.length}개 · 읽지 않음 {unread}개</p>
          <button type="button" disabled={unread === 0 || busy || loading} onClick={() => void markRead(items.filter(item => !item.read).map(item => item.id))} className="mt-3 min-h-11 w-full rounded-md border border-[var(--gc-line)] px-3 text-sm disabled:opacity-50">표시된 알림 모두 읽음</button>
          <p className="mt-3 text-xs text-[var(--gc-muted)]">요약은 최근 30개 알림을 기준으로 합니다.</p>
        </aside>
      </div>
      {preview && <Link href="/layout-preview" className="mt-5 inline-flex min-h-11 items-center text-sm underline">레이아웃 실험실로 돌아가기</Link>}
    </div>
  );
}
