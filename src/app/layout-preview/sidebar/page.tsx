"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity, ArrowUpRight, Compass, Home, Images, Link2, Orbit,
  PanelLeftClose, PanelLeftOpen, PenLine, Plus, Search, UserRound, ChevronDown,
} from "lucide-react";

const groups = [
  { title: "탐색", items: [
    { label: "홈", href: "/", icon: Home },
    { label: "탐색", href: "/explore", icon: Compass },
    { label: "유니버스", href: "/universe", icon: Orbit },
    { label: "갤러리", href: "/gallery", icon: Images },
    { label: "통합 검색", href: "/search", icon: Search },
  ] },
  { title: "서비스", items: [
    { label: "Wormhole", href: "/wormhole", icon: Link2 },
    { label: "스포츠", href: "/sports", icon: Activity },
  ] },
  { title: "나의 공간", items: [
    { label: "내 활동", href: "/me", icon: UserRound },
  ] },
] as const;

const actions = [
  { label: "새 글 작성", href: "/universe/write", icon: PenLine },
  { label: "유니버스 만들기", href: "/universe/create", icon: Plus },
] as const;

const items = [...groups[0].items, ...groups[1].items, ...groups[2].items, ...actions];
const row = "flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium outline-offset-2 hover:bg-[var(--gc-panel-muted)] focus-visible:outline-2 focus-visible:outline-[var(--gc-accent)]";

export default function SidebarPreviewPage() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selected, setSelected] = useState<string>("/");
  const [hiddenGroups, setHiddenGroups] = useState<string[]>([]);
  const current = items.find(item => item.href === selected) ?? items[0];

  function toggleGroup(title: string) {
    setHiddenGroups(previous => previous.includes(title)
      ? previous.filter(group => group !== title)
      : [...previous, title]);
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 text-[var(--gc-ink)]">
      <header className="mb-5">
        <p className="text-xs font-semibold text-[var(--gc-muted)]">DRAWING VERSE / LAYOUT LAB</p>
        <h1 className="mt-1 text-2xl font-bold">새 사이드바 실험실</h1>
        <p className="mt-2 text-sm text-[var(--gc-muted)]">메뉴 선택, 모바일 메뉴 접기, 그룹 접기, 아이콘 모드를 체험하세요. 실제 공통 사이드바는 바뀌지 않습니다.</p>
      </header>

      <div className="flex min-h-[520px] flex-col overflow-hidden rounded-xl border border-[var(--gc-line)] bg-[var(--gc-panel)] sm:flex-row">
        <aside aria-label="새 사이드바 미리보기" className={`flex min-w-0 shrink-0 flex-col border-b border-[var(--gc-line)] p-2 sm:border-b-0 sm:border-r ${collapsed ? "sm:w-[68px]" : "sm:w-56"}`}>
          <div className="flex min-h-12 items-center justify-between gap-2 px-2">
            <button type="button" aria-expanded={mobileOpen} aria-controls="preview-mobile-menu" onClick={() => setMobileOpen(open => !open)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 text-sm font-semibold sm:hidden">
              <span>메뉴 · {current.label}</span><ChevronDown size={18} className={mobileOpen ? "rotate-180" : ""} aria-hidden="true" />
            </button>
            {!collapsed && <span className="hidden truncate text-sm font-bold sm:block">Verse Navigator</span>}
            <button type="button" aria-label={collapsed ? "사이드바 펼치기" : "사이드바 접기"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)} className="hidden size-10 shrink-0 place-items-center rounded-lg hover:bg-[var(--gc-panel-muted)] sm:grid">
              {collapsed ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
            </button>
          </div>

          <div id="preview-mobile-menu" className={`${mobileOpen ? "flex" : "hidden"} min-w-0 flex-1 flex-col sm:flex`}>
          <div className="grid grid-cols-1 gap-1 border-b border-[var(--gc-line)] pb-3 sm:grid-cols-1">
            {actions.map(({ label, href, icon: Icon }) => (
              <button key={href} type="button" title={collapsed ? label : undefined} aria-label={label} aria-pressed={selected === href} onClick={() => { setSelected(href); setMobileOpen(false); }} className={`${row} ${collapsed ? "sm:justify-center" : ""} ${selected === href ? "bg-[var(--gc-accent-soft)]" : "border border-[var(--gc-line)]"}`}>
                <Icon size={18} className="shrink-0" aria-hidden="true" />
                <span className={collapsed ? "sm:hidden" : ""}>{label}</span>
              </button>
            ))}
          </div>

          <nav aria-label="미리보기 메뉴" className="flex-1 space-y-3 py-3">
            {groups.map((group, index) => {
              const open = !hiddenGroups.includes(group.title);
              return (
                <div key={group.title}>
                  {(
                    <button type="button" aria-expanded={open} aria-controls={`preview-group-${index}`} onClick={() => toggleGroup(group.title)} className={`flex min-h-11 w-full items-center justify-between px-3 text-xs font-semibold text-[var(--gc-muted)] ${collapsed ? "sm:hidden" : ""}`}>
                      {group.title}<ChevronDown size={14} className={open ? "" : "-rotate-90"} aria-hidden="true" />
                    </button>
                  )}
                  <div id={`preview-group-${index}`} className={`${open ? "block" : "hidden"} ${collapsed ? "sm:block" : ""}`}>
                    <div className={`grid gap-1 ${"grid-cols-1"}`}>
                      {group.items.map(({ label, href, icon: Icon }) => (
                        <button key={href} type="button" aria-label={label} title={collapsed ? label : undefined} aria-pressed={selected === href} onClick={() => { setSelected(href); setMobileOpen(false); }} className={`${row} ${collapsed ? "sm:justify-center" : ""} ${selected === href ? "bg-[var(--gc-accent-soft)] font-semibold text-[var(--gc-ink)]" : "text-[var(--gc-muted)]"}`}>
                          <Icon size={18} className="shrink-0" aria-hidden="true" />
                          <span className={`truncate ${collapsed ? "sm:hidden" : ""}`}>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </nav>
          {!collapsed && <p className="border-t border-[var(--gc-line)] px-3 py-3 text-xs text-[var(--gc-muted)]">계정 및 테마는 기존 공통 UI에서 관리합니다.</p>}
          </div>
        </aside>

        <section aria-label="선택한 메뉴" className="min-w-0 flex-1 p-4 sm:p-6">
          <div className="flex items-center gap-2 text-xs text-[var(--gc-muted)]"><Orbit size={15} aria-hidden="true" /> DRAWING VERSE</div>
          <h2 className="mt-4 text-xl font-bold">{current.label}</h2>
          <p className="mt-2 break-all font-mono text-xs text-[var(--gc-muted)]">{current.href}</p>
          <p className="mt-4 text-sm text-[var(--gc-muted)]">현재는 레이아웃 실험 화면입니다. 선택한 메뉴의 실제 페이지로 이동할 수도 있어요.</p>
          <Link href={current.href} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--gc-line)] px-4 text-sm font-semibold hover:bg-[var(--gc-panel-muted)]">
            실제 페이지 열기 <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>

      <p className="mt-4 text-xs text-[var(--gc-muted)]">북마크는 현재 홈 피드 안에서 이용합니다. 계정·테마·기존 공통 탐색 메뉴는 이 실험에서 변경하지 않았습니다.</p>
      <Link href="/layout-preview" className="mt-4 inline-flex min-h-10 items-center text-sm font-medium underline">레이아웃 실험실로 돌아가기</Link>
    </div>
  );
}
