"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, Bookmark, Compass, Heart, Images, MessageCircle,
  Link2, Orbit, PenLine, Pencil, Plus, Radio, ScrollText,
} from "lucide-react";
import VersePulse from "@/components/Home/VersePulse";
import { useSupabaseUser } from "@/hooks/useSupabaseUser";
import { supabase } from "@/lib/supabase/client";
import { BOOKMARK_LIMIT, bookmarkClient, legacyBookmarks, listBookmarks, saveBookmark } from "@/lib/post-bookmarks";
import styles from "./home.module.css";

const feedTabs = [
  { value: "all", label: "최신" },
  { value: "following", label: "구독 중" },
  { value: "popular", label: "인기" },
  { value: "saved", label: "북마크" },
] as const;

type FeedSort = (typeof feedTabs)[number]["value"];

type HomeConfig = {
  heroTitle: string;
  heroHighlight: string;
  heroSuffix: string;
  heroDesc: string;
  tags: string[];
  notices: string[];
};

type HomePost = {
  id: string | number;
  title: string;
  excerpt: string;
  href: string;
  author: string;
  universe: string;
  createdAt: number;
  likes: number;
  comments: number;
};

type HomeUniverse = {
  slug: string;
  name: string;
  description: string | null;
  category: string | null;
  members: number;
};

const defaultConfig: HomeConfig = {
  heroTitle: "너의 이야기가",
  heroHighlight: "우주가 되는 곳",
  heroSuffix: "",
  heroDesc: "관심사로 모여 글과 그림을 나누는 커뮤니티.",
  tags: ["야구", "역사", "게임", "음악", "창작"],
  notices: [
    "[공지] 드버스 커뮤니티 이용 안내",
    "[안내] 관심 있는 Universe를 구독해 보세요",
    "[안내] 신규 이용자 가이드 업데이트",
  ],
};

const destinations = [
  { href: "/gallery", label: "갤러리", description: "창작 작품 둘러보기", icon: Images },
  { href: "/sports", label: "스포츠 관제실", description: "KBO 일정과 결과 보기", icon: Activity },
  { href: "/wormhole", label: "Wormhole", description: "두 유니버스 함께 보기", icon: Link2 },
];

const actionClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold";
const secondaryAction = `${actionClass} ${styles.secondary}`;
const primaryAction = `${actionClass} ${styles.primary}`;
const textLink = `inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-semibold hover:underline ${styles.accent}`;
const fieldClass = `w-full rounded-lg border px-3 py-2 font-normal ${styles.secondary}`;

const formatCount = new Intl.NumberFormat("ko-KR");
const formatDate = new Intl.DateTimeFormat("ko-KR", { month: "short", day: "numeric" });

function parseHomeConfig(value: unknown): HomeConfig | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<HomeConfig>;
  const text = (key: "heroTitle" | "heroHighlight" | "heroSuffix" | "heroDesc", length: number) =>
    typeof candidate[key] === "string" ? candidate[key].slice(0, length) : defaultConfig[key];
  const list = (key: "tags" | "notices", limit: number) =>
    Array.isArray(candidate[key])
      ? candidate[key].filter((item) => typeof item === "string").map((item) => item.slice(0, 80)).slice(0, limit)
      : defaultConfig[key];

  return {
    heroTitle: text("heroTitle", 80),
    heroHighlight: text("heroHighlight", 80),
    heroSuffix: text("heroSuffix", 80),
    heroDesc: text("heroDesc", 320),
    tags: list("tags", 10),
    notices: list("notices", 8),
  };
}

function subscribeToHomeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readHomeStorage(userId?: string) {
  if (!userId) return null;
  try {
    return localStorage.getItem(`dv_home_config:${userId}`) ?? localStorage.getItem("dv_home_config");
  } catch (error) {
    console.warn("Failed to read home config", error);
    return null;
  }
}

function parseStoredConfig(value: string | null) {
  if (!value) return null;
  try {
    return parseHomeConfig(JSON.parse(value));
  } catch {
    return null;
  }
}

type PersonalConfig = { userId: string; config: HomeConfig };

let homeFeedSubscription = 0;

export default function HomeClient() {
  const { user, loading: userLoading } = useSupabaseUser();
  const [posts, setPosts] = useState<HomePost[]>([]);
  const [universes, setUniverses] = useState<HomeUniverse[]>([]);
  const [universeNames, setUniverseNames] = useState(() => new Map<string, string>());
  const [counts, setCounts] = useState<{ posts: number | null; universes: number | null; artworks: number | null }>({
    posts: null, universes: null, artworks: null,
  });
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({ posts: false, universes: false });
  const reload = useRef<(() => Promise<void>) | null>(null);
  const [feedSort, setFeedSort] = useState<FeedSort>("all");
  const [following, setFollowing] = useState<{ userId: string; posts: HomePost[]; names: Map<string, string>; error: boolean; hasSubscriptions: boolean } | null>(null);
  const [followingRetry, setFollowingRetry] = useState(0);

  const [saved, setSaved] = useState<PersonalConfig | null>(null);
  const [editor, setEditor] = useState<PersonalConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ userId: string; message: string } | null>(null);

  const userId = user?.id;
  const [bookmarkState, setBookmarkState] = useState<{ owner: string; ids: string[]; error: boolean } | null>(null);
  const [bookmarkPosts, setBookmarkPosts] = useState<{ owner: string; key: string; posts: HomePost[]; error: boolean } | null>(null);
  const bookmarkIds = bookmarkState?.owner === userId ? bookmarkState?.ids ?? [] : [];
  const bookmarkKey = JSON.stringify(bookmarkIds);
  const [bookmarkRetry, setBookmarkRetry] = useState(0);
  const [bookmarkBusy, setBookmarkBusy] = useState<string | null>(null);
  const bookmarkOperation = useRef<string | null>(null);
  const bookmarkRevision = useRef(0);
  const [bookmarkNotice, setBookmarkNotice] = useState<{ owner: string; message: string } | null>(null);
  const [legacy, setLegacy] = useState<{ owner: string; count: number; error: boolean } | null>(null);
  const viewingBookmarks = feedSort === "saved";

  useEffect(() => {
    if (!userId) return;
    const owner = userId;
    const key = "dv_bookmarks:" + owner;
    let active = true;
    let lastRequest = 0;

    function readLegacy() {
      try {
        setLegacy({ owner, count: legacyBookmarks(key).length, error: false });
      } catch {
        setLegacy({ owner, count: 0, error: true });
      }
    }

    async function load() {
      const request = ++lastRequest;
      const revision = bookmarkRevision.current;
      const isCurrent = () => active && request === lastRequest &&
        bookmarkRevision.current === revision && bookmarkOperation.current !== owner;
      try {
        const client = await bookmarkClient(owner);
        const ids = await listBookmarks(client, owner);
        if (isCurrent()) {
          setBookmarkState({ owner, ids, error: false });
        }
      } catch {
        if (isCurrent()) {
          setBookmarkState({ owner, ids: [], error: true });
        }
      }
    }

    readLegacy();
    void load();
    window.addEventListener("focus", load);
    window.addEventListener("storage", readLegacy);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", readLegacy);
    };
  }, [userId, viewingBookmarks, bookmarkRetry]);

  async function changeBookmarks(action: "save" | "delete" | "import", ids: string[] = []) {
    if (!userId || bookmarkOperation.current || bookmarkState?.owner !== userId || bookmarkState.error) return;
    const owner = userId;
    bookmarkOperation.current = owner;
    bookmarkRevision.current += 1;
    setBookmarkBusy(owner);
    setBookmarkNotice(null);
    try {
      const client = await bookmarkClient(owner);
      if (action === "save") {
        if (bookmarkIds.length < BOOKMARK_LIMIT) await saveBookmark(client, ids[0]);
      } else if (action === "delete") {
        for (let offset = 0; offset < ids.length; offset += 100) {
          const { error } = await client.from("post_bookmarks").delete()
            .eq("user_id", owner).in("post_id", ids.slice(offset, offset + 100));
          if (error) throw error;
        }
      } else {
        const key = "dv_bookmarks:" + owner;
        const pending = legacyBookmarks(key);
        const serverIds = new Set(await listBookmarks(client, owner));
        const copied = new Set(pending.filter(id => serverIds.has(id)));
        const available = Math.max(0, BOOKMARK_LIMIT - serverIds.size);
        const candidates = pending.filter(id => !copied.has(id));
        try {
          const visible = new Set<string>();
          for (let offset = 0; available && offset < candidates.length; offset += 100) {
            const { data, error } = await client.from("posts").select("id::text")
              .in("id", candidates.slice(offset, offset + 100));
            if (error) throw error;
            for (const post of data) visible.add(post.id);
            if (visible.size >= available) break;
          }
          for (const id of candidates.filter(id => visible.has(id)).slice(0, available).reverse()) {
            try {
              await saveBookmark(client, id);
              copied.add(id);
            } catch (error) {
              const code = (error as { code?: string })?.code;
              if (code !== "42501" && code !== "23503") throw error;
            }
          }
        } finally {
          // Re-read before cleanup so another tab's new local bookmarks are retained.
          if (copied.size) {
            const current: unknown[] = JSON.parse(localStorage.getItem(key) ?? "[]");
            const remaining = current.filter(id => typeof id !== "string" || !copied.has(id));
            localStorage.setItem(key, JSON.stringify(remaining));
          }
        }
        if (copied.size < pending.length) {
          setBookmarkNotice({ owner, message: "옮기지 못한 북마크는 이 브라우저에 남겨뒀어요. 글을 다시 볼 수 있거나 보관함에 자리가 생기면 다시 시도해 주세요." });
        }
      }
      const updated = await listBookmarks(client, owner);
      setBookmarkState({ owner, ids: updated, error: false });
    } catch {
      setBookmarkNotice({ owner, message: action === "import"
        ? "북마크 가져오기를 마치지 못했어요. 다시 시도해 주세요."
        : "북마크 변경을 확인하지 못했어요. 목록을 다시 불러온 뒤 확인해 주세요." });
    } finally {
      bookmarkOperation.current = null;
      setBookmarkBusy(null);
      setBookmarkRetry(n => n + 1);
    }
  }

  useEffect(() => {
    if (!userId || feedSort !== "saved") return;
    let active = true;
    const ids: string[] = JSON.parse(bookmarkKey);
    async function load() {
      try {
        if (!ids.length) {
          if (active) setBookmarkPosts({ owner: userId!, key: bookmarkKey, posts: [], error: false });
          return;
        }
        const client = await bookmarkClient(userId!);
        const data = [];
        for (let offset = 0; offset < ids.length; offset += 100) {
          const response = await client.from("posts").select("*,bookmark_id:id::text").in("id", ids.slice(offset, offset + 100));
          if (response.error) throw response.error;
          data.push(...response.data);
        }
        const rows: HomePost[] = data.filter(post => post.universe_slug).map(post => ({
          id: post.bookmark_id, title: post.title || "제목 없는 글",
          excerpt: typeof post.content === "string" ? post.content.trim().slice(0, 280) : "",
          href: "/universe/" + encodeURIComponent(post.universe_slug) + "/" + encodeURIComponent(post.public_id || post.bookmark_id),
          author: post.author || "알 수 없는 작성자", universe: post.universe_slug,
          createdAt: Date.parse(post.created_at) || 0, likes: post.like_count ?? post.likes_count ?? 0,
          comments: post.comment_count ?? post.comments_count ?? 0,
        }));
        if (active) setBookmarkPosts({ owner: userId!, key: bookmarkKey, posts: ids.flatMap(id => rows.filter(post => String(post.id) === id)), error: false });
      } catch {
        if (active) setBookmarkPosts({ owner: userId!, key: bookmarkKey, posts: [], error: true });
      }
    }
    void load();
    return () => { active = false; };
  }, [userId, feedSort, bookmarkKey, bookmarkRetry]);
  const storageSnapshot = useSyncExternalStore(
    subscribeToHomeStorage,
    () => readHomeStorage(userId),
    () => null,
  );
  const config = userId
    ? parseHomeConfig(user.user_metadata?.home_config) ??
      (saved?.userId === userId ? saved.config : parseStoredConfig(storageSnapshot)) ??
      defaultConfig
    : defaultConfig;
  const draft = userId && editor?.userId === userId ? editor.config : null;
  const saveMessage = userId && feedback?.userId === userId ? feedback.message : "";

  useEffect(() => {
    let active = true;
    let request = 0;

    async function loadData() {
      const version = ++request;
      try {
        const [postsResult, universesResult, galleryResult] = await Promise.all([
          supabase.from("posts").select("*,bookmark_id:id::text", { count: "exact" })
            .not("universe_slug", "is", null)
            .order("created_at", { ascending: false })
            .limit(10),
          supabase.from("universes")
            .select("slug,name,description,category,subscriber_count", { count: "exact" })
            .eq("visibility", "public")
            .eq("moderation_status", "active")
            .is("parent_slug", null)
            .order("created_at", { ascending: false })
            .limit(4),
          supabase.from("gallery").select("id", { count: "exact", head: true }),
        ]);

        if (!active || version !== request) return;

        setErrors({ posts: Boolean(postsResult.error), universes: Boolean(universesResult.error) });
        const postRows = (postsResult.data ?? []).filter((post) => post.universe_slug);
        setPosts(postRows.map((post) => ({
          id: post.bookmark_id,
          title: post.title || "제목 없는 글",
          excerpt: typeof post.content === "string" ? post.content.trim().slice(0, 280).replace(/\s+/g, " ") : "",
          href: `/universe/${encodeURIComponent(post.universe_slug)}/${encodeURIComponent(post.public_id || post.bookmark_id)}`,
          author: post.author || "알 수 없는 작성자",
          universe: post.universe_slug,
          createdAt: Date.parse(post.created_at) || 0,
          likes: post.like_count ?? post.likes_count ?? 0,
          comments: post.comment_count ?? post.comments_count ?? 0,
        })));
        setUniverses((universesResult.data ?? []).filter((universe) => universe.slug).map((universe) => ({
          slug: universe.slug,
          name: universe.name,
          description: universe.description,
          category: universe.category,
          members: universe.subscriber_count ?? 0,
        })));
        setCounts({ posts: postsResult.count, universes: universesResult.count, artworks: galleryResult.count });

        const names = new Map<string, string>(
          (universesResult.data ?? []).map(({ slug, name }) => [slug, name]),
        );
        setUniverseNames(names);
        const missing = [...new Set<string>(postRows.map((post) => post.universe_slug))]
          .filter((slug) => !names.has(slug));
        if (missing.length) {
          void Promise.resolve(supabase.from("universes").select("slug,name").in("slug", missing))
            .then(({ data }) => {
              if (!active || version !== request || !data?.length) return;
              setUniverseNames(new Map([...names, ...data.map(({ slug, name }) => [slug, name] as const)]));
            })
            .catch((error) => console.warn("Failed to load universe names", error));
        }
      } catch (error) {
        if (!active || version !== request) return;
        console.error("Failed to load home data", error);
        setErrors({ posts: true, universes: true });
      } finally {
        if (active && version === request) setLoading(false);
      }
    }

    reload.current = loadData;
    void loadData();
    const channel = supabase.channel(`home-feed:${++homeFeedSubscription}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, () => void loadData())
      .on("postgres_changes", { event: "*", schema: "public", table: "universes" }, () => void loadData())
      .subscribe();

    return () => {
      active = false;
      reload.current = null;
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || feedSort !== "following") return;
    let active = true;
    let version = 0;
    const owner = userId;
    async function loadFollowing() {
      const request = ++version;
      try {
        const subscriptions = await supabase.from("universe_subscriptions")
          .select("universe_slug").eq("user_id", owner);
        if (subscriptions.error) throw subscriptions.error;
        const slugs = [...new Set<string>((subscriptions.data ?? []).map(row => String(row.universe_slug)))];
        if (!active || request !== version) return;
        if (!slugs.length) {
          setFollowing({ userId: owner, posts: [], names: new Map(), error: false, hasSubscriptions: false });
          return;
        }
        const allowed = await supabase.from("universes").select("slug,name")
          .in("slug", slugs).eq("moderation_status", "active");
        if (allowed.error) throw allowed.error;
        const names = new Map<string, string>((allowed.data ?? []).map(row => [row.slug, row.name]));
        const visibleSlugs = [...names.keys()];
        const result = visibleSlugs.length
          ? await supabase.from("posts").select("*,bookmark_id:id::text").in("universe_slug", visibleSlugs)
            .order("created_at", { ascending: false }).limit(10)
          : { data: [], error: null };
        if (result.error) throw result.error;
        const postRows = (result.data ?? []).filter(post => post.universe_slug);
          const followingPosts: HomePost[] = postRows.map((post) => ({
          id: post.bookmark_id,
          title: post.title || "제목 없는 글",
          excerpt: typeof post.content === "string" ? post.content.trim().slice(0, 280).replace(/\s+/g, " ") : "",
          href: `/universe/${encodeURIComponent(post.universe_slug)}/${encodeURIComponent(post.public_id || post.bookmark_id)}`,
          author: post.author || "알 수 없는 작성자",
          universe: post.universe_slug,
          createdAt: Date.parse(post.created_at) || 0,
          likes: post.like_count ?? post.likes_count ?? 0,
          comments: post.comment_count ?? post.comments_count ?? 0,
          }));

        if (active && request === version) setFollowing({ userId: owner, posts: followingPosts, names, error: false, hasSubscriptions: true });
      } catch (error) {
        console.warn("Failed to load following feed", error);
        if (active && request === version) setFollowing({ userId: owner, posts: [], names: new Map(), error: true, hasSubscriptions: false });
      }
    }
    void loadFollowing();
    const channel = supabase.channel(`home-following:${++homeFeedSubscription}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, () => void loadFollowing())
      .on("postgres_changes", { event: "*", schema: "public", table: "universe_subscriptions", filter: `user_id=eq.${owner}` }, () => void loadFollowing())
      .subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [userId, feedSort, followingRetry]);

  function updateDraft(next: HomeConfig) {
    if (userId) setEditor({ userId, config: next });
  }

  async function saveHome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || !draft || saving) return;

    const next = parseHomeConfig(draft);
    if (!next || !next.heroTitle.trim() || !next.heroHighlight.trim() || !next.heroDesc.trim()) {
      setFeedback({ userId, message: "제목과 소개 문구를 입력해 주세요." });
      return;
    }

    next.tags = next.tags.map((tag) => tag.trim()).filter(Boolean);
    next.notices = next.notices.map((notice) => notice.trim()).filter(Boolean);

    setSaving(true);
    setFeedback(null);
    try {
      const { error } = await supabase.auth.updateUser({ data: { home_config: next } });
      if (error) throw error;

      try {
        localStorage.setItem(`dv_home_config:${userId}`, JSON.stringify(next));
        localStorage.removeItem("dv_home_config");
      } catch (error) {
        console.warn("Failed to cache home config locally", error);
      }

      setSaved({ userId, config: next });
      setEditor((current) => current?.userId === userId ? null : current);
      setFeedback({ userId, message: "내 홈에 저장됐어요." });
    } catch (error) {
      console.error("Failed to save home config", error);
      setFeedback({ userId, message: "저장에 실패했어요. 잠시 후 다시 시도해 주세요." });
    } finally {
      setSaving(false);
    }
  }

  const currentFollowing = following?.userId === userId ? following : null;
  const isFollowing = feedSort === "following";
  const feedNames = isFollowing ? currentFollowing?.names : universeNames;
  const isSaved = feedSort === "saved";
  const currentBookmarks = bookmarkPosts?.owner === userId && bookmarkPosts?.key === bookmarkKey ? bookmarkPosts : null;
  const unavailableBookmarkIds = currentBookmarks && !currentBookmarks.error
    ? bookmarkIds.filter(id => !currentBookmarks.posts.some(post => String(post.id) === id))
    : [];
  const ranked = isSaved ? currentBookmarks?.posts ?? [] : isFollowing ? currentFollowing?.posts ?? [] : feedSort === "all" ? posts : [...posts].sort((a, b) => {
    return b.likes + b.comments - (a.likes + a.comments) || b.createdAt - a.createdAt;
  });

  const retry = () => {
    setLoading(true);
    void reload.current?.();
  };

  const latestPost = errors.posts ? undefined : posts[0];
  const notices = config.notices.filter((notice) => notice.trim());
  const tags = config.tags.filter((tag) => tag.trim());

  return (
    <main className={`mx-auto w-full max-w-[1320px] px-4 py-4 sm:px-6 sm:py-6 lg:px-8 ${styles.page}`}>
      <header className="mb-3">
        <h1 className="text-2xl font-bold">홈</h1>
        <p className={`mt-1 text-sm ${styles.muted}`}>관심사와 창작으로 연결되는 커뮤니티</p>
      </header>

      {user && !userLoading && !draft && (
        <div className={styles.editBar} style={{ marginBlock: ".75rem .7rem" }}>
          <button type="button" className={styles.edit}
            onClick={() => { updateDraft(config); setFeedback(null); }}>
            <Pencil size={15} aria-hidden="true" /> 홈 편집
          </button>
        </div>
      )}

      {draft && (
        <form onSubmit={saveHome} className={`${styles.panel} mb-6 space-y-4 p-4 sm:p-5`}>
          <h2 className="text-lg font-bold">내 홈 편집</h2>
          <fieldset disabled={saving} className="min-w-0 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              {([
                ["heroTitle", "제목"],
                ["heroHighlight", "강조 문구"],
                ["heroSuffix", "마무리 문구"],
              ] as const).map(([key, label]) => (
                <label key={key} className="min-w-0 space-y-1 text-sm font-semibold">
                  <span>{label}</span>
                  <input
                    className={fieldClass}
                    value={draft[key]}
                    maxLength={80}
                    required={key !== "heroSuffix"}
                    onChange={(event) => updateDraft({ ...draft, [key]: event.target.value })}
                  />
                </label>
              ))}
            </div>
            <label className="block space-y-1 text-sm font-semibold">
              <span>소개</span>
              <textarea className={fieldClass} rows={2} maxLength={320} required value={draft.heroDesc}
                onChange={(event) => updateDraft({ ...draft, heroDesc: event.target.value })} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {([["tags", "관심 주제 (한 줄에 하나, 최대 10개)"], ["notices", "공지 (한 줄에 하나, 최대 8개)"]] as const).map(([key, label]) => (
                <label key={key} className="min-w-0 space-y-1 text-sm font-semibold">
                  <span>{label}</span>
                  <textarea className={fieldClass} rows={3} value={draft[key].join("\n")}
                    onChange={(event) => updateDraft({ ...draft, [key]: event.target.value.split("\n") })} />
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex items-center gap-2">
            <button type="submit" disabled={saving} className={`${primaryAction} disabled:opacity-60`}>{saving ? "저장 중…" : "저장"}</button>
            <button type="button" disabled={saving} className={secondaryAction}
              onClick={() => { setEditor(null); setFeedback(null); }}>취소</button>
          </div>
        </form>
      )}
      {saveMessage && <p role="status" className={`mb-4 text-sm ${styles.muted}`}>{saveMessage}</p>}

      <div className={`${styles.content} mt-5`}>
        <section id="home-feed" aria-labelledby="home-feed-heading" className={`${styles.panel} ${styles.feed}`}>
          <div className={styles.panelHeading}>
            <h2 id="home-feed-heading"><ScrollText size={19} aria-hidden="true" /> 커뮤니티 피드</h2>
            <div role="group" aria-label="글 정렬" className={styles.feedSort}>
              {feedTabs.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={feedSort === value}
                  onClick={() => { if (value === "following" && feedSort !== value) setFollowing(null); setFeedSort(value); }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-b border-[var(--gc-line)] p-4 sm:p-5">
            <p className="text-sm font-semibold">오늘은 어떤 이야기를 나눌까요?</p>
            <p className={`mt-1 text-xs ${styles.muted}`}>유니버스에 글을 남기거나 갤러리에 작품을 올려보세요.</p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Link href="/universe/write" className={primaryAction}>
                <PenLine size={16} aria-hidden="true" /> 글 쓰기
              </Link>
              <Link href="/gallery/upload" className={secondaryAction}>
                <Images size={16} aria-hidden="true" /> 작품 올리기
              </Link>
            </div>
          </div>

          {userId && bookmarkNotice?.owner === userId && (
            <p role="alert" className={styles.panelMessage}>{bookmarkNotice.message}</p>
          )}
          {isSaved && userId && bookmarkState?.owner === userId && !bookmarkState.error && (
            <div className="space-y-2 px-4 pt-3">
              <p className={`text-xs ${styles.muted}`}>저장 {bookmarkIds.length}/{BOOKMARK_LIMIT} · 계정에 저장됩니다.</p>
              {legacy?.owner === userId && legacy.error && (
                <p role="alert" className="text-sm">이 브라우저의 기존 북마크를 읽지 못했어요.</p>
              )}
              {legacy?.owner === userId && legacy.count > 0 && (
                <button type="button" className={secondaryAction} disabled={!!bookmarkBusy}
                  onClick={() => void changeBookmarks("import")}>
                  이 브라우저의 북마크 {legacy.count}개 가져오기
                </button>
              )}
              {unavailableBookmarkIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--gc-line)] p-3">
                  <p className="text-sm">현재 볼 수 없는 저장 글 {unavailableBookmarkIds.length}개</p>
                  <button type="button" className={secondaryAction} disabled={!!bookmarkBusy}
                    onClick={() => void changeBookmarks("delete", unavailableBookmarkIds)}>목록에서 제거</button>
                </div>
              )}
            </div>
          )}
          {isSaved && !userLoading && !userId ? (
            <div className={styles.panelMessage}><Link href="/login" className={textLink}>로그인하고 북마크 사용하기</Link></div>
          ) : isSaved && bookmarkState?.owner === userId && bookmarkState?.error ? (
            <div className={styles.panelMessage}>
              <p role="alert" className="mb-3">북마크를 불러오지 못했어요.</p>
              <button type="button" className={secondaryAction} onClick={() => setBookmarkRetry(n => n + 1)}>다시 시도</button>
            </div>
          ) : isSaved && currentBookmarks?.error ? (
            <div className={styles.panelMessage}>
              <p role="alert" className="mb-3">저장한 글을 불러오지 못했어요.</p>
              <button type="button" className={secondaryAction} onClick={() => { setBookmarkPosts(null); setBookmarkRetry(n => n + 1); }}>다시 시도</button>
            </div>
          ) : isSaved && (userLoading || !currentBookmarks || bookmarkState?.owner !== userId) ? (
            <p role="status" className={styles.panelMessage}>북마크를 불러오는 중…</p>
          ) : isSaved && ranked.length === 0 ? (
            <div className={styles.panelMessage}><p>저장한 글이 없거나 더 이상 볼 수 없는 글이에요.</p><button className={textLink} onClick={() => setFeedSort("all")}>최신 글 둘러보기</button></div>
          ) : isFollowing && !userLoading && !userId ? (
            <div className={styles.panelMessage}>
              <p className={styles.muted}>로그인하면 구독한 유니버스의 글을 모아볼 수 있어요.</p>
              <Link href="/login" className={textLink}>로그인하기 <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>
          ) : (!isSaved && (isFollowing ? userLoading || !currentFollowing : loading)) ? (
            <p role="status" className={`${styles.panelMessage} ${styles.muted}`}>글을 불러오는 중…</p>
          ) : (!isSaved && (isFollowing ? currentFollowing?.error : errors.posts)) ? (
            <div className={styles.panelMessage}>
              <p role="status" className={`mb-3 ${styles.muted}`}>글 목록을 불러오지 못했어요.</p>
              <button type="button" className={secondaryAction} onClick={() => { if (isFollowing) { setFollowing(null); setFollowingRetry(n => n + 1); } else retry(); }}>다시 시도</button>
            </div>
          ) : ranked.length === 0 ? (
            <div className={styles.panelMessage}>
              <p className={styles.muted}>{isFollowing ? currentFollowing?.hasSubscriptions ? "구독한 유니버스에 아직 글이 없어요." : "아직 구독한 유니버스가 없어요." : "아직 올라온 글이 없어요."}</p>
              <Link href={isFollowing ? "/universe" : "/universe/write"} className={textLink}>{isFollowing ? "유니버스 둘러보기" : "첫 이야기 쓰기"} <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>
          ) : (
            <ul className={styles.rows}>
              {(isSaved ? ranked : ranked.slice(0, 7)).map((post) => (
                <li key={post.id}>
                  <Link href={post.href} className={styles.feedLink}>
                    <div className="min-w-0">
                      {feedNames?.get(post.universe) && (
                        <p className={styles.place}>{feedNames.get(post.universe)}</p>
                      )}
                      <h3>{post.title}</h3>
                      {post.excerpt && <p className={styles.postExcerpt}>{post.excerpt}</p>}
                      <p className={styles.postByline}>
                        {post.author}{post.createdAt > 0 && <> · <time dateTime={new Date(post.createdAt).toISOString()}>{formatDate.format(post.createdAt)}</time></>}
                      </p>
                    </div>
                    <span className={styles.postCounts}>
                      <span><Heart size={14} aria-hidden="true" /><span className="sr-only">좋아요 </span>{formatCount.format(post.likes)}</span>
                      <span><MessageCircle size={14} aria-hidden="true" /><span className="sr-only">댓글 </span>{formatCount.format(post.comments)}</span>
                    </span>
                    <ArrowUpRight size={16} className={styles.feedArrow} aria-hidden="true" />
                  </Link>
                  {userId && <div className="flex justify-end px-4 pb-2"><button type="button" disabled={!!bookmarkBusy || bookmarkState?.owner !== userId || bookmarkState?.error || (!bookmarkIds.includes(String(post.id)) && bookmarkIds.length >= BOOKMARK_LIMIT)} aria-pressed={bookmarkIds.includes(String(post.id))} className={`${textLink} disabled:opacity-50`} onClick={() => void changeBookmarks(bookmarkIds.includes(String(post.id)) ? "delete" : "save", [String(post.id)])}><Bookmark size={16} fill={bookmarkIds.includes(String(post.id)) ? "currentColor" : "none"} aria-hidden="true" />{bookmarkIds.includes(String(post.id)) ? "저장 취소" : "저장"}</button></div>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside aria-label="유니버스와 탐색" className="min-w-0 space-y-5">
          <section aria-labelledby="home-universes-heading" className={styles.panel}>
            <div className={styles.panelHeading}>
              <h2 id="home-universes-heading"><Orbit size={19} aria-hidden="true" /> 새 유니버스</h2>
              <Link href="/universe" className={textLink}>전체 보기 <ArrowRight size={13} aria-hidden="true" /></Link>
            </div>
            {loading ? (
              <p role="status" className={`${styles.panelMessage} ${styles.muted}`}>유니버스를 불러오는 중…</p>
            ) : errors.universes ? (
              <div className={styles.panelMessage}>
                <p role="status" className={`mb-3 ${styles.muted}`}>유니버스를 불러오지 못했어요.</p>
                <button type="button" className={secondaryAction} onClick={retry}>다시 시도</button>
              </div>
            ) : universes.length === 0 ? (
              <p className={`${styles.panelMessage} ${styles.muted}`}>아직 공개 유니버스가 없어요.</p>
            ) : (
              <ul className={styles.universeList}>
                {universes.map((universe) => (
                  <li key={universe.slug}>
                    <Link href={`/universe/${encodeURIComponent(universe.slug)}`} className={styles.universeLink}>
                      <span className={styles.universeIcon} aria-hidden="true"><Orbit size={18} /></span>
                      <div className="min-w-0">
                        <h3>{universe.name}</h3>
                        {universe.description && <p className={styles.universeDescription}>{universe.description}</p>}
                        <p className={styles.universeMeta}>
                          {universe.category && <span>{universe.category}</span>}
                          구독 {formatCount.format(universe.members)}
                        </p>
                      </div>
                      <ArrowUpRight size={14} className={styles.universeArrow} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <div className={styles.panelFooter}>
              <Link href="/universe/create" className={textLink}>
                <Plus size={15} aria-hidden="true" /> 유니버스 만들기
              </Link>
            </div>
          </section>

          {(notices.length > 0 || tags.length > 0) && (
            <section aria-labelledby="home-notices-heading" className={styles.panel}>
              <div className={styles.panelHeading}>
                <h2 id="home-notices-heading">{notices.length > 0 ? "공지와 안내" : "관심 주제"}</h2>
              </div>
              {notices.length > 0 && (
                <ul className={styles.notices}>
                  {notices.map((notice, index) => <li key={`${notice}-${index}`}>{notice}</li>)}
                </ul>
              )}
              {tags.length > 0 && (
                <ul aria-label="관심 주제" className={styles.tags}>
                  {tags.map((tag, index) => (
                    <li key={`${tag}-${index}`}>
                      <Link href={`/search?query=${encodeURIComponent(tag)}`}>#{tag}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </aside>
      </div>

      <section aria-label="내 홈 소개" className={`${styles.hero} mt-6`}>
        <div className={styles.intro}>
          <h2 className={styles.title}>
            {config.heroTitle} <span>{config.heroHighlight}{config.heroSuffix}</span>
          </h2>
          <p className={styles.description}>{config.heroDesc}</p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link href="/universe" className={`${actionClass} ${styles.heroPrimary}`}>
              <Compass size={16} aria-hidden="true" /> Universe 탐색
            </Link>
            <Link href="#home-feed" className={`${actionClass} ${styles.heroSecondary}`}>
              <ScrollText size={16} aria-hidden="true" /> 게시글 보기
            </Link>
          </div>
        </div>
        {latestPost && (
          <Link href={latestPost.href} className={styles.featured}>
            <div className="min-w-0">
              <p className={styles.featuredLabel}>가장 최근에 올라온 글</p>
              <p className={styles.featuredTitle}>{latestPost.title}</p>
              <p className={styles.featuredMeta}>
                {universeNames.get(latestPost.universe) || latestPost.author}
              </p>
            </div>
            <ArrowUpRight size={19} className="mt-0.5 shrink-0" aria-hidden="true" />
          </Link>
        )}
      </section>

      <nav aria-label="바로가기" className={styles.shortcuts}>
        <ul>
          {destinations.map(({ href, label, description, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className={styles.shortcut}>
                <span className={styles.shortcutIcon}><Icon size={19} aria-hidden="true" /></span>
                <ArrowUpRight size={15} className={styles.shortcutArrow} aria-hidden="true" />
                <span className={styles.shortcutTitle}>{label}</span>
                <span className={styles.shortcutDescription}>{description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-labelledby="home-activity-heading" className={`${styles.panel} ${styles.activity}`}>
        <div className={styles.panelHeading}>
          <h2 id="home-activity-heading"><Radio size={19} aria-hidden="true" /> 드버스 활동</h2>
        </div>
        <div className={styles.activityBody}>
          <dl className={styles.activityTotals}>
            {([
              ["유니버스 게시글", counts.posts, "#home-feed"],
              ["공개 유니버스", counts.universes, "/universe"],
              ["갤러리 작품", counts.artworks, "/gallery"],
            ] as const).map(([label, count, href]) => (
              <div key={label}>
                <dt><Link href={href}>{label}</Link></dt>
                <dd>{count === null ? "—" : formatCount.format(count)}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.pulse}><VersePulse /></div>
        </div>
      </section>
    </main>
  );
}
