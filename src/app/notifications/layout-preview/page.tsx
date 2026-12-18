"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, Heart, MessageCircle, Sparkles, Trophy } from "lucide-react";

const examples = [
  { id: 1, title: "새 댓글", message: "게시글에 댓글이 달렸습니다.", read: false, Icon: MessageCircle },
  { id: 2, title: "새 좋아요", message: "게시글에 좋아요가 추가되었습니다.", read: false, Icon: Heart },
  { id: 3, title: "새 구독", message: "세계관에 새 구독자가 생겼습니다.", read: true, Icon: Sparkles },
  { id: 4, title: "업적 달성", message: "새 업적을 달성했습니다.", read: true, Icon: Trophy },
];

export default function NotificationsLayoutPreview() {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState(examples);
  const unread = items.filter(item => !item.read).length;
  const visible = filter === "all" ? items : items.filter(item => !item.read);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <header className="mb-6">
        <p className="text-xs text-[var(--gc-muted)]">DRAWING VERSE / LAYOUT LAB</p>
        <h1 className="mt-2 text-2xl font-bold">알림</h1>
        <p className="mt-2 text-sm text-[var(--gc-muted)]">예시 데이터로 알림 목록과 필터의 배치를 확인합니다. 실제 알림에는 영향을 주지 않습니다.</p>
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
          {visible.length === 0 ? (
            <div role="status" className="p-8 text-center text-sm text-[var(--gc-muted)]">
              <Bell className="mx-auto mb-3 size-6" aria-hidden="true" /> 읽지 않은 알림이 없습니다.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--gc-line)]">
              {visible.map(({ id, title, message, read, Icon }) => (
                <li key={id} className="flex flex-wrap items-start gap-3 p-4">
                  <Icon className="mt-1 size-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-sm font-semibold">{title}</h2>
                    <p className="mt-1 break-words text-sm text-[var(--gc-muted)]">{message}</p>
                    <p className="mt-1 text-xs text-[var(--gc-muted)]">{read ? "읽음" : "읽지 않음"} · 예시 알림</p>
                  </div>
                  {!read && <button type="button" aria-label={title + " 읽음 처리"} className="min-h-11 rounded-md border border-[var(--gc-line)] px-3 text-xs" onClick={() => setItems(previous => previous.map(item => item.id === id ? { ...item, read: true } : item))}>읽음 처리</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="rounded-lg border border-[var(--gc-line)] p-4">
          <h2 className="font-semibold">알림 요약</h2>
          <p aria-live="polite" className="mt-2 text-sm">전체 {items.length}개 · 읽지 않음 {unread}개</p>
          <button type="button" disabled={unread === 0} onClick={() => setItems(previous => previous.map(item => ({ ...item, read: true })))} className="mt-3 min-h-11 w-full rounded-md border border-[var(--gc-line)] px-3 text-sm disabled:opacity-50">모두 읽음 처리</button>
          <p className="mt-3 text-xs text-[var(--gc-muted)]">새로고침하면 예시 상태가 초기화됩니다.</p>
        </aside>
      </div>
      <Link href="/layout-preview" className="mt-5 inline-flex min-h-11 items-center text-sm underline">레이아웃 실험실로 돌아가기</Link>
    </div>
  );
}
