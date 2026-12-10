"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Activity, Compass, Home, Images, Link2, Menu, Orbit, PenLine, Plus, Search, UserRound, X, LogOut } from "lucide-react";
import SearchBar from "@/components/Common/SearchBar";
import ThemeToggle from "@/components/Common/ThemeToggle";
import NotificationCenter from "@/components/Notifications/NotificationCenter";
import { useSupabaseUser } from "@/hooks/useSupabaseUser";
import { supabase } from "@/lib/supabase/client";
import styles from "./reboot-shell.module.css";

const discovery = [
  { label: "홈", href: "/", icon: Home },
  { label: "탐색", href: "/explore", icon: Compass },
  { label: "유니버스", href: "/universe", icon: Orbit },
  { label: "갤러리", href: "/gallery", icon: Images },
];
const services = [
  { label: "Wormhole", href: "/wormhole", icon: Link2 },
  { label: "스포츠", href: "/sports", icon: Activity },
];
const create = [
  { label: "글 쓰기", href: "/universe/write", icon: PenLine },
  { label: "유니버스 만들기", href: "/universe/create", icon: Plus },
];
function activePath(pathname: string, href: string) {
  if (href === "/") return pathname === href;
  if (href === "/universe" && (pathname === "/universe/create" || pathname.endsWith("/write"))) return false;
  return pathname === href || pathname.startsWith(href + "/");
}

export default function RebootShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, loading } = useSupabaseUser();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const open = menuPath === pathname;
  const profile = user ? "/users/" + encodeURIComponent(user.id) : "/login";
  const personal = [
    { label: "내 프로필", href: user ? profile : "/me", icon: UserRound },
    { label: "내 활동", href: user ? profile + "/activity" : "/login", icon: Activity },
  ];
  const groups = [
    { label: "탐색", items: discovery },
    { label: "창작", items: create },
    { label: "서비스", items: services },
    { label: "나의 공간", items: personal },
  ];

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.replace("/login");
    } catch {
      setError("로그아웃하지 못했어요. 다시 시도해 주세요.");
      setSigningOut(false);
    }
  }

  if (/^\/(login|signup|register|auth)(\/|$)/.test(pathname)) {
    return (
      <div className={`${styles.shell} ${styles.authShell}`} data-reboot-auth>
        <header className={styles.authHeader}>
          <Link href="/" className={styles.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/branding/dverse-logo-mark.svg" alt="" />
            <span>Drawing Verse</span>
          </Link>
          <ThemeToggle />
        </header>
        <div id="dv-main-content" tabIndex={-1} className={styles.authContent}>{children}</div>
      </div>
    );
  }

  const navigation = (mobile: boolean) => groups.map(group => (
    <section key={group.label} className={styles.group}>
      <h2>{group.label}</h2>
      {group.items.map(({ label, href, icon: Icon }) => {
        const active = activePath(pathname, href) && !(label === "내 프로필" && pathname.startsWith(href + "/activity"));
        return (
          <Link key={label} href={href} onClick={mobile ? () => setMenuPath(null) : undefined}
            aria-current={active ? "page" : undefined}
            className={styles.item}>
            <Icon size={19} aria-hidden="true" /><span>{label}</span>
          </Link>
        );
      })}
    </section>
  ));
  const account = (
    <div className={styles.account}>
      {loading ? <span role="status">계정 확인 중…</span> : user ? (
        <button type="button" disabled={signingOut} onClick={signOut} className={styles.item}>
          <LogOut size={19} aria-hidden="true" />{signingOut ? "로그아웃 중…" : "로그아웃"}
        </button>
      ) : <Link href="/login" onClick={() => setMenuPath(null)} className={styles.item}><UserRound size={19} aria-hidden="true" />로그인</Link>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand} onClick={() => setMenuPath(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/branding/dverse-logo-mark.svg" alt="" />
          <span>Drawing Verse</span>
        </Link>
        <div className={styles.search}><SearchBar placeholder="유니버스, 게시글, 작품 검색" className="w-full" /></div>
        <div className={styles.actions}>
          <Link href="/search" aria-label="통합 검색" className={styles.mobileSearch}><Search size={20} aria-hidden="true" /></Link>
          <NotificationCenter inline />
          <ThemeToggle />
          <Link href={profile} aria-label={user ? "내 프로필" : "로그인"} className={styles.iconLink}><UserRound size={20} aria-hidden="true" /></Link>
        </div>
      </header>
      <div className={styles.workspace}>
        <aside className={styles.sidebar}>
          <nav aria-label="주요 메뉴" className={styles.nav}>{navigation(false)}</nav>
          {account}
        </aside>
        <div id="dv-main-content" tabIndex={-1} className={`dv-route-content ${styles.content}`}>{children}</div>
      </div>
      {open && (
        <nav aria-label="전체 메뉴" id="reboot-mobile-menu" className={styles.mobileMenu}>
          <div className={styles.mobileMenuHeading}><strong>전체 메뉴</strong><button type="button" aria-label="메뉴 닫기" onClick={() => setMenuPath(null)} className={styles.iconLink}><X size={20} /></button></div>
          {navigation(true)}
          {account}
        </nav>
      )}
      <nav aria-label="모바일 주요 메뉴" className={styles.bottom}>
        {discovery.map(({ label, href, icon: Icon }) => (
          <Link key={href} href={href} onClick={() => setMenuPath(null)} aria-current={activePath(pathname, href) ? "page" : undefined}>
            <Icon size={21} aria-hidden="true" /><span>{label}</span>
          </Link>
        ))}
        <button type="button" aria-expanded={open} aria-controls={open ? "reboot-mobile-menu" : undefined} onClick={() => setMenuPath(open ? null : pathname)}>
          {open ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}<span>더 보기</span>
        </button>
      </nav>
    </div>
  );
}
