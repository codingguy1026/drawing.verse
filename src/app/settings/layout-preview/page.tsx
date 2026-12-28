import Link from "next/link";
import { createRequestSupabase } from "@/lib/supabase/request";

const sections = [
  { id: "account", title: "계정 설정", rows: [
    ["프로필 정보", "닉네임과 자기소개 등 공개 프로필 정보"],
    ["로그인 및 보안", "로그인 정보와 계정 보안 관리"],
  ] },
  { id: "notifications", title: "알림 설정", rows: [
    ["활동 알림", "댓글, 좋아요 및 구독 알림 설정"],
    ["알림 전달 방식", "알림을 받을 방식 관리"],
  ] },
  { id: "privacy", title: "개인정보 설정", rows: [
    ["프로필 공개 범위", "다른 사용자에게 표시되는 정보 관리"],
    ["차단 관리", "차단한 계정 관리"],
  ] },
] as const;

export default async function SettingsLayoutPreview() {
  const supabase = await createRequestSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  const profileResult = user && !authError
    ? await supabase.from("profiles").select("display_name,nickname,bio").eq("id", user.id).maybeSingle()
    : null;
  const profile = profileResult?.data;
  const profileError = profileResult?.error;

  return (
    <main id="dv-main-content" className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <header className="mb-6">
        <p className="text-xs text-[var(--gc-muted)]">DRAWING VERSE / LAYOUT LAB</p>
        <h1 className="mt-2 text-2xl font-bold">설정</h1>
        <p className="mt-2 text-sm text-[var(--gc-muted)]">계정 프로필과 로그인 정보를 확인할 수 있습니다. 다른 설정은 아직 연동되지 않았습니다.</p>
      </header>
      <div className="grid items-start gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label="설정 항목" className="min-w-0 rounded-lg border border-[var(--gc-line)] p-3">
          <ul className="flex flex-wrap gap-2 md:flex-col">
            {sections.map(section => (
              <li key={section.id}>
                <a href={"#" + section.id} className="flex min-h-11 items-center rounded-md px-3 text-sm hover:underline focus-visible:outline focus-visible:outline-2">{section.title}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-4">
          {sections.map(section => (
            <section key={section.id} id={section.id} aria-labelledby={section.id + "-heading"} className="scroll-mt-24 rounded-lg border border-[var(--gc-line)]">
              <h2 id={section.id + "-heading"} className="border-b border-[var(--gc-line)] p-4 font-semibold">{section.title}</h2>
              <ul className="divide-y divide-[var(--gc-line)]">
                {section.rows.map(([title, description]) => (
                  <li key={title} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-sm font-medium">{title}</h3>
                      <p className="mt-1 break-words text-sm text-[var(--gc-muted)]">{description}</p>
                    </div>
                    {section.id === "account" && title === "프로필 정보" ? (
                      <div className="w-full space-y-2">
                        {authError && authError.name !== "AuthSessionMissingError" ? (
                          <p role="alert" className="text-sm">로그인 상태를 확인하지 못했습니다. 새로고침해 주세요.</p>
                        ) : !user ? (
                          <Link href="/login" className="inline-flex min-h-11 items-center text-sm underline">로그인</Link>
                        ) : profileError ? (
                          <p role="alert" className="text-sm">프로필을 불러오지 못했습니다. 새로고침해 주세요.</p>
                        ) : (
                          <>
                            <dl className="space-y-2 text-sm">
                              <div><dt className="text-[var(--gc-muted)]">표시 이름</dt><dd className="break-words">{profile?.display_name || profile?.nickname || "미설정"}</dd></div>
                              <div><dt className="text-[var(--gc-muted)]">자기소개</dt><dd className="whitespace-pre-wrap break-words">{profile?.bio || "미설정"}</dd></div>
                            </dl>
                            {profile ? <Link href={`/users/${user.id}/edit`} className="inline-flex min-h-11 items-center text-sm underline">프로필 편집</Link> : <p className="text-sm">등록된 프로필이 없습니다.</p>}
                          </>
                        )}
                      </div>
                    ) : section.id === "account" && title === "로그인 및 보안" ? (
                      <div className="w-full space-y-2">
                        {authError && authError.name !== "AuthSessionMissingError" ? (
                          <p role="alert" className="text-sm">로그인 상태를 확인하지 못했습니다. 새로고침해 주세요.</p>
                        ) : !user ? (
                          <Link href="/login" className="inline-flex min-h-11 items-center text-sm underline">로그인</Link>
                        ) : (
                          <>
                            <dl className="space-y-2 text-sm">
                              <div><dt className="text-[var(--gc-muted)]">로그인 이메일</dt><dd className="break-all">{user.email || "등록된 이메일 없음"}</dd></div>
                              <div><dt className="text-[var(--gc-muted)]">이메일 확인 상태</dt><dd>{!user.email ? "해당 없음" : user.email_confirmed_at ? "확인 완료" : "미확인"}</dd></div>
                            </dl>
                            <p className="text-xs text-[var(--gc-muted)]">비밀번호 변경 및 추가 보안 설정은 연동 예정입니다.</p>
                          </>
                        )}
                      </div>
                    ) : section.id === "notifications" && title === "활동 알림" ? (
                      <fieldset className="w-full space-y-2" disabled aria-describedby="notification-preview-note">
                        <legend className="sr-only">활동 알림 유형</legend>
                        {["댓글 알림", "좋아요 알림", "구독 알림"].map(label => (
                          <label key={label} className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-[var(--gc-line)] px-3 text-sm">
                            <span>{label}</span>
                            <input type="checkbox" className="h-5 w-5" />
                          </label>
                        ))}
                        <p id="notification-preview-note" className="text-xs text-[var(--gc-muted)]">레이아웃 미리보기입니다. 현재 설정값을 표시하지 않으며 저장 기능은 아직 연동되지 않았습니다.</p>
                      </fieldset>
                    ) : section.id === "privacy" && title === "차단 관리" ? (
                      <div className="w-full space-y-3" aria-labelledby="blocked-preview-heading">
                        <h4 id="blocked-preview-heading" className="text-sm font-medium">차단한 사용자</h4>
                        <p className="text-xs text-[var(--gc-muted)]">레이아웃 미리보기입니다. 실제 차단 목록은 아직 연결되지 않았습니다.</p>
                        <div className="rounded-md border border-[var(--gc-line)] p-4 text-center">
                          <p className="text-sm">차단 사용자 목록 표시 영역</p>
                          <p className="mt-1 text-xs text-[var(--gc-muted)]">데이터 연동 후 차단한 계정을 확인할 수 있습니다.</p>
                        </div>
                        <details className="rounded-md border border-[var(--gc-line)] p-3 text-sm">
                          <summary className="cursor-pointer">상태별 레이아웃 예시</summary>
                          <div className="mt-3 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span>예시 사용자 (실제 계정 아님)</span>
                              <button type="button" disabled className="rounded-md border border-[var(--gc-line)] px-3 py-2 opacity-50">차단 해제</button>
                            </div>
                            <p>불러오는 중: 차단 목록을 불러오는 중입니다.</p>
                            <p>빈 목록: 차단한 사용자가 없습니다.</p>
                            <p>오류: 목록을 불러오지 못했습니다.</p>
                          </div>
                        </details>
                      </div>
                    ) : <span className="shrink-0 text-xs text-[var(--gc-muted)]">연동 예정</span>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <Link href="/layout-preview" className="mt-5 inline-flex min-h-11 items-center text-sm underline">레이아웃 실험실로 돌아가기</Link>
    </main>
  );
}
