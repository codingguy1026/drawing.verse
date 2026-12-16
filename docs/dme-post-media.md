# Drawing Verse 게시물 영상 Provider

현재 공개 라우트와 편집기에는 연결하지 않았다. `src/app/universe/[slug]/write/page.tsx`는 브라우저에서 Supabase의 posts에 직접 쓰며 이미지에 공개 URL을 사용한다. `src/app/api/posts/route.ts`는 조회만 지원하고 개별 조회 라우트는 별도 postsStore를 사용한다. 현재 마이그레이션으로는 서버가 비공개 글, 신고, 검토, 삭제와 영상 참조의 일관성을 보장할 수 없다. 공개 이미지 주소에 동영상을 넣지 않는다.

## 서버 계약

- `src/lib/dme/server.ts`의 createPostMedia는 요청별 Supabase 세션에서 JWT를 가져와 getUser로 검증한다. DME_ORIGIN과 DME_VERSE_TOKEN은 서버 전용이다. DME도 서비스 키와 서명된 계정의 verse 범위를 검증한다.
- `src/lib/dme/post-media.ts`는 구현된 서버 권한 저장소를 주입받는다. 글쓰기 권한과 실제 이용 허락이 확인돼야 업로드한다. 원본은 최대 64 MiB, 180초, 짧은 변 기준 최대 720p다. 60초 이하는 직접 MP4, 나머지는 HLS를 사용한다. 등록 주체는 작업 원장에 남고 재생은 verse 서비스 계정만 허가된다.
- 사용자에게 주는 작업 ID로 상태를 조회하거나 취소할 때 요청자와 소유자를 비교한다. 실패·취소·미완료 작업은 첨부할 수 없다. 제출 중 연결이 끊기면 AbortSignal을 전달하며 등록 후에는 cancel을 호출할 수 있다. 같은 원본은 DME에서 409로 거절한다.
- 서버는 게시물 작성자와 유니버스를 다시 확인하고 트랜잭션 안에서 안정적인 미디어 ID를 연결해야 한다. 읽기 권한과 검토 결과는 매번 발급 전후로 확인한다. 신고 처리로 검토 대상이 되면 새 재생 허가를 중단한다. 이미 발급된 티켓은 DME 권리 철회 또는 만료까지 유효하다.
- 삭제는 해당 글의 참조만 해제한다. 여러 글에서 공유하는 파일은 그대로 둔다. 서명 URL, JWT와 서비스 키는 첨부 데이터에 넣지 않는다. `src/lib/dme/sdk.ts`는 DME의 `sdk/drawing-media.ts`와 바이트가 같은 고정본이다.

## 검증과 배포 전 작업

`node --experimental-strip-types --test tests/post-media.test.mjs`로 권한과 실패 조건을 확인한다. 일회용 로컬 DME를 127.0.0.1:8051에 시작하고 임시 ES256 공개 키와 verse 서비스 키를 구성한다. 동일한 DME_VERSE_TOKEN, 임시 TEST_JWT와 TEST_USER를 설정한 뒤 `VERSE_DME_CHECK=1 node --experimental-strip-types --test tests/post-media.test.mjs`로 실인코딩, 중복 차단, MP4 바이트 구간, 비공개 포스터, 검토와 참조 수명을 확인한다. 테스트의 게시물 저장소는 메모리 대역이다. 외부 계정과 DB는 사용하지 않는다.

실제 연결에는 작성·삭제와 원자적으로 동작하는 게시물 참조 테이블, 검토·신고 상태, 유니버스 멤버십 및 게시물별 읽기 권한을 검증하는 RLS와 서버 구현이 필요하다. 그 뒤 업로드 진행률, 첨부 미리보기와 인라인 재생을 편집기·피드에 연결하고 실제 비공개 계정 사이에서 검증한다. 검토 중인 글의 접근을 즉시 끊어야 할 경우 게시물별 세션 철회도 추가한다.
