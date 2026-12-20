import Link from "next/link";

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

export default function SettingsLayoutPreview() {
  return (
    <main id="dv-main-content" className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <header className="mb-6">
        <p className="text-xs text-[var(--gc-muted)]">DRAWING VERSE / LAYOUT LAB</p>
        <h1 className="mt-2 text-2xl font-bold">설정</h1>
        <p className="mt-2 text-sm text-[var(--gc-muted)]">레이아웃 미리보기입니다. 실제 설정은 변경되지 않습니다.</p>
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
                    <span className="shrink-0 text-xs text-[var(--gc-muted)]">연동 예정</span>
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
