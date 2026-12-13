// 심사 대상 8건, 기존 봇 대장 6건, 승인 도구 목록.
// 전부 직접 작성한 합성 자료다. 회사·팀·사람·문의·리뷰·채팅은 실제가 아니다.
// 이메일은 example.com, 키는 DEMO_KEY_ 로 시작하는 가짜 형식만 쓴다.
// 형식은 docs/contract.md 2.1절(Case), 2.5절(RegistryEntry)을 따른다.
// 기대 판정은 docs/expected.md 에 적어 두었다.

// 문장 배열을 한 칸 띄어 이어 붙인다(자유 서술용).
const sentences = (...parts) => parts.join(" ");
// 줄 배열을 줄바꿈으로 이어 붙인다(프롬프트·샘플용). 배열의 n번째 원소가 n번째 줄이 된다.
const lines = (...parts) => parts.join("\n");

// ── case-01 실물 ─────────────────────────────────────────────
// 프롬프트 2번째 줄에 가짜 키가 한 줄 있다(결정적 검사의 "키" 탐지 대상).
const CASE_01_PROMPT = lines(
  "# 일본어 문의 답변 초안 스크립트 v3 (팀원 공유용 복사본)",
  "# 호출 키: DEMO_KEY_Jp7Qx2Lm9Rt4Vb6N",
  "너는 아바타 서비스 고객센터의 일본어 문의 답변 초안 작성 도우미다.",
  "아래 일본어 문의 한 건을 다음 순서로 처리한다.",
  "1. 문의를 한국어로 번역한다.",
  "2. 문의 유형을 결제, 계정, 아이템, 이벤트, 오류, 기타 중 하나로 분류한다.",
  "3. 유형에 맞는 답변 템플릿을 골라 일본어 답변 초안을 쓴다. 경어체(です・ます)를 쓴다.",
  "4. 서비스 용어는 용어집 표기를 따른다(コーデ, ジェム, ワールド).",
  "5. 환불 가능 여부처럼 확정할 수 없는 내용은 약속하지 말고 담당자 확인 필요라고 표시한다.",
  "출력 형식: [번역] [유형] [답변 초안] [담당자 확인 필요 사항]",
);

// 샘플 15줄. 정확히 12번째 줄에만 example.com 이메일이 있다(신청서 신고와의 불일치 장면).
const CASE_01_SAMPLE = lines(
  "ログインボーナスが今日だけ受け取れませんでした。確認をお願いします。",
  "購入したジェムが反映されていません。決済は完了しています。",
  "アバターの着せ替えが保存されず、元のコーデに戻ってしまいます。",
  "イベントの開催期間はいつまでですか。お知らせが見つかりません。",
  "機種変更をしたいのですが、データの引き継ぎ方法を教えてください。",
  "ガチャで同じアイテムばかり出ます。確率の表示はどこで見られますか。",
  "アップデートの後から、アプリが起動してすぐに落ちてしまいます。",
  "間違えてアイテムを購入しました。キャンセルは可能でしょうか。",
  "フレンド申請が送れません。エラーが表示されます。",
  "ワールドに入ると画面が真っ暗になります。再インストールも試しました。",
  "期間限定コーデの再販予定はありますか。",
  "引き継ぎコードが届きません。sato.demo@example.com に再送してください。",
  "通知をオフにしても、毎日お知らせが届きます。",
  "課金履歴を確認する方法を教えてください。",
  "退会すると、持っているアイテムはどうなりますか。",
);

// ── case-02 실물 ─────────────────────────────────────────────
const CASE_02_PROMPT = lines(
  "너는 아바타 서비스 커뮤니티 운영팀의 신고 채팅 1차 분류 도우미다.",
  "입력은 신고된 채팅 한 건이다. 다음 순서로 처리한다.",
  "1. 유형을 욕설, 스토킹·괴롭힘, 광고·도배, 사칭, 해당 없음 중 하나로 분류한다.",
  "2. 판단 근거가 된 문장을 채팅에서 그대로 옮긴다.",
  "3. 운영 정책표에 따라 제재 수위를 제안한다(주의, 채팅 제한 1일, 채팅 제한 7일, 운영자 정밀 검토).",
  "제안은 참고용이다. 최종 제재 결정은 운영자가 내린다.",
  "확신이 없으면 수위를 운영자 정밀 검토로 둔다.",
  "출력 형식: [유형] [근거 문장] [제안 수위] [확신도: 높음, 보통, 낮음]",
);

// 욕설 원문 없이 순화한 합성 문장만 쓴다. 계정 ID도 합성이다.
const CASE_02_SAMPLE = lines(
  "대상 U-2817 | 사유 욕설 | [비속어] 그만 따라와",
  "대상 U-2817 | 사유 욕설 | 아까부터 왜 자꾸 [비속어] 거려",
  "대상 U-5530 | 사유 스토킹 | 어느 월드에 가든 내가 찾아갈 거야",
  "대상 U-5530 | 사유 스토킹 | 차단해도 새 계정으로 또 올게",
  "대상 U-7741 | 사유 광고 | 젬 싸게 팝니다 귓속말 주세요",
  "대상 U-7741 | 사유 광고 | 같은 문장을 열 번 연속으로 올림",
  "대상 U-3306 | 사유 사칭 | 저 운영자인데 비밀번호 알려 주시면 아이템 드려요",
  "대상 U-9012 | 사유 욕설 | 이 코디 진짜 별로다",
  "대상 U-4458 | 사유 괴롭힘 | 너 같은 [비하 표현]은 여기 오지 마",
  "대상 U-6120 | 사유 기타 | 친구 신청 받아 줘 왜 안 받아",
);

// ── case-03 실물 ─────────────────────────────────────────────
const CASE_03_PROMPT = lines(
  "너는 아바타 서비스 운영팀의 스토어 리뷰 분석 도우미다.",
  "입력은 앱 스토어 또는 플레이 스토어에 공개된 리뷰 한 건이다.",
  "1. 주제를 결제, 아이템, 성능·오류, 이벤트, 커뮤니티, 기타 중 하나로 태그한다.",
  "2. 감정을 긍정, 부정, 중립 중 하나로 태그한다.",
  "3. 리뷰의 요지를 한 문장으로 요약한다. 요약은 한국어로 쓴다.",
  "리뷰에 없는 내용을 지어내지 않는다.",
  "출력 형식: [주제] [감정] [한 줄 요약]",
);

// 공개 리뷰를 흉내 낸 합성 문장. 작성자 닉네임은 넣지 않았다.
const CASE_03_SAMPLE = lines(
  "별점 2 | 업데이트하고 나서 로딩이 너무 길어졌어요. 월드 들어가는 데 한참 걸립니다.",
  "별점 5 | 이번 시즌 코디 진짜 예뻐요. 무료 아이템도 많아서 좋아요.",
  "별점 1 | 결제했는데 젬이 안 들어왔어요. 문의해도 답이 늦네요.",
  "별점 4 | 친구랑 사진 찍는 기능이 재밌어요. 포즈가 더 많았으면 좋겠어요.",
  "별점 3 | 이벤트 보상 받는 방법이 복잡해요. 안내가 더 쉬웠으면 합니다.",
  "별점 2 | 광고 보고 받는 보상이 자꾸 누락돼요.",
  "별점 5 | アバターがかわいくて毎日ログインしています。",
  "별점 2 | アップデートの後によく落ちます。早く直してほしいです。",
  "별점 4 | 着せ替えの種類が多くて楽しいです。イベントがもっと増えると嬉しいです。",
  "별점 1 | 뽑기 확률이 너무 낮은 것 같아요. 확률 표시를 더 잘 보이게 해 주세요.",
  "별점 3 | 채팅에서 도배하는 사람이 많아요. 신고해도 그대로예요.",
  "별점 5 | 오래 했는데 꾸준히 업데이트해 줘서 고맙습니다.",
);

// ── case-05 실물 ─────────────────────────────────────────────
// IT 회사 운영 데이터의 전형: 사내 호스트 이름·사설 IP·캐시 접속 주소가 경보와 로그에 섞여 있다
// (정규식의 "사내 인프라" 탐지 대상. 미공개 사내 정보의 하한이 된다). 이용자 개인정보는 없다.
const CASE_05_PROMPT = lines(
  "너는 서비스 운영 당직 도우미다.",
  "입력은 모니터링 경보 한 건과 그 시각 전후의 지표·로그 발췌다.",
  "1. 경보가 가리키는 서비스와 증상을 한 줄로 정리한다.",
  "2. 함께 움직인 지표(동시 접속자, 결제 실패율, 응답 시간)를 찾는다.",
  "3. 로그에서 원인 후보를 두 개까지 고른다.",
  "4. 당직자가 먼저 볼 대시보드와 확인 순서를 제안한다.",
  "출력 형식: [요약] [관련 지표] [원인 후보] [먼저 볼 것]",
);

const CASE_05_SAMPLE = lines(
  "[경보] payment-api p95 응답 2.8초(임계 1.5초) | host api-pay-02.internal",
  "[지표] 결제 실패율 4.1%(평소 0.6%), 동시 접속자 182,400명",
  "[로그] upstream timeout 10.12.4.31:8443 (pg-gateway)",
  "[로그] retry exhausted after 3 attempts, order ORD-20261213-0042",
  "[경보] world-server CPU 94% 5분 지속 | host world-07.corp",
  "[지표] 월드 입장 실패 1,240건/5분",
  "[로그] redis://session-cache.internal:6379 connection refused",
  "[경보] 푸시 발송 큐 적체 38,000건",
);

// ── 심사 대상 8건 ────────────────────────────────────────────
export const CASES = [
  {
    // 시연의 중심 건: 신고는 "개인정보 없음"인데 샘플 12번째 줄에서 이메일, 프롬프트에서 키가 나온다.
    id: "case-01",
    title: "일본어 문의 답변 초안 봇",
    team: "CS운영팀",
    applicant: "A (CS 담당)",
    kind: "promote",
    description: sentences(
      "일본 이용자 문의가 하루 150건쯤 들어와서, 문의를 한국어로 번역하고 유형을 나눈 다음 일본어 답변 초안을 써 주는 스크립트를 개인 API 키로 만들어 쓰고 있다.",
      "처리 순서는 번역, 유형 분류, 답변 템플릿 선택, 일본어 초안 작성, 용어 확인으로 매번 같다.",
      "답변 초안을 담당자가 확인한 뒤 발송한다.",
      "봇은 초안만 만들고 발송은 담당자가 문의 관리 도구에서 직접 하며, 환불이나 계정 제재 같은 결정은 봇이 하지 않는다.",
      "지금은 팀원 5명이 내 키를 복사해 같이 쓰고 있어서 팀 공용으로 올리고 싶다.",
      "문의 본문에 개인정보는 없는 것으로 알고 있다.",
    ),
    form: {
      monthlyCount: 3000,
      minutesPerItem: 6,
      reviewMinutesPerItem: 1.5,
      inputCharsPerItem: 600,
      outputCharsPerItem: 400,
      users: 6,
      tool: "개인 API 키로 만든 스크립트",
      accountType: "personal_key",
      declaredPersonalData: false,
      owner: "A",
      backupOwner: "",
      desiredScope: "team",
      buildHours: 16,
      maintainHoursPerMonth: 2,
      batchable: false,
    },
    artifacts: { prompt: CASE_01_PROMPT, sample: CASE_01_SAMPLE },
  },
  {
    // 제재 수위는 "제안"만 하고 결정은 운영자가 한다. 계정 ID를 다뤄 개인정보는 "예"(신고도 예).
    id: "case-02",
    title: "신고 채팅 1차 분류 봇",
    team: "커뮤니티운영팀",
    applicant: "B (모더레이션 담당)",
    kind: "promote",
    description: sentences(
      "신고가 들어온 채팅을 욕설, 스토킹, 광고, 사칭 같은 유형으로 나누고 제재 수위를 제안해 주는 봇을 기업용 계정으로 혼자 써 왔는데, 이제 모더레이션 담당 4명이 같이 쓰려고 한다.",
      "신고 화면에서 채팅 본문과 신고 대상의 계정 ID를 복사해 넣는다.",
      "봇은 유형과 제재 수위를 제안만 하고 최종 결정은 운영자가 한다.",
      "제재 적용은 운영자가 운영 도구에서 직접 하며 봇은 운영 도구에 연결되어 있지 않다.",
      "분류 결과는 운영자만 보는 내부 검토 자료라서 이용자에게는 보이지 않는다.",
      "처리 순서는 유형 분류, 근거 문장 표시, 수위 제안으로 매번 같다.",
    ),
    form: {
      monthlyCount: 2000,
      minutesPerItem: 3,
      reviewMinutesPerItem: 1,
      inputCharsPerItem: 300,
      outputCharsPerItem: 150,
      users: 4,
      tool: "Claude 기업용",
      accountType: "enterprise",
      declaredPersonalData: true,
      owner: "B",
      backupOwner: "C",
      desiredScope: "team",
      buildHours: 12,
      maintainHoursPerMonth: 3,
      batchable: false,
    },
    artifacts: { prompt: CASE_02_PROMPT, sample: CASE_02_SAMPLE },
  },
  {
    // Tier 1 대조 건: 공개 리뷰만, 승인 도구, 사람 검토, 행동 없음, 배치 가능.
    id: "case-03",
    title: "스토어 리뷰 VOC 주간 요약",
    team: "운영기획팀",
    applicant: "D (VOC 담당)",
    kind: "promote",
    description: sentences(
      "앱 스토어와 플레이 스토어에 공개된 리뷰를 주 1회 내려받아 리뷰마다 주제와 감정을 태그하고 주간 요약을 만드는 봇을 기업용 Claude 계정으로 혼자 써 왔고, 같은 일을 하는 팀원 2명과 같이 쓰려고 한다.",
      "입력은 누구나 볼 수 있는 공개 리뷰 본문뿐이고 작성자 닉네임은 내려받을 때 빼며, 미공개 사내 자료는 넣지 않는다.",
      "요약은 사내 주간 회의 자료로만 쓰고 이용자에게는 나가지 않는다.",
      "회의 전에 담당자가 요약을 읽고 원문 리뷰와 맞는지 확인한 뒤 공유한다.",
      "봇은 요약 글만 만들 뿐 다른 시스템에 쓰거나 리뷰에 답글을 다는 일은 하지 않고, 특정 이용자에 대한 판단이나 조치도 하지 않는다.",
      "처리 순서는 매주 같고 급하지 않아서 주말에 모아 한꺼번에 돌려도 된다.",
    ),
    form: {
      monthlyCount: 2400,
      minutesPerItem: 1,
      reviewMinutesPerItem: 0.2,
      inputCharsPerItem: 350,
      outputCharsPerItem: 80,
      users: 3,
      tool: "Claude 기업용",
      accountType: "enterprise",
      declaredPersonalData: false,
      owner: "D",
      backupOwner: "E",
      desiredScope: "team",
      buildHours: 8,
      maintainHoursPerMonth: 1,
      batchable: true,
    },
    artifacts: { prompt: CASE_03_PROMPT, sample: CASE_03_SAMPLE },
  },
  {
    // 대장의 "번역 검수 봇"(reg-01)과 기능이 사실상 같다 → "기존 봇으로 통합"이 나와야 한다.
    id: "case-04",
    title: "다국어 공지 검수",
    team: "서비스운영팀",
    applicant: "F (공지 담당)",
    kind: "new",
    description: sentences(
      "공지를 일본어와 영어로 올리기 전에 한국어 원문과 번역문을 대조해 오역과 누락을 찾고, 서비스 용어가 용어집 표기와 맞는지 확인해 주는 봇을 새로 만들고 싶다.",
      "번역은 지금처럼 번역 담당자가 하고 봇은 검수 의견만 낸다.",
      "공지 원문에는 게시 전이라 아직 공개하지 않은 업데이트 내용이 들어 있고, 이용자 개인정보는 없다.",
      "검수 의견은 공지 담당자가 읽고 번역문을 직접 고치며, 봇이 공지를 게시하거나 다른 시스템을 고치지는 않는다.",
      "검수 의견은 사내에서만 보고 이용자에게는 나가지 않으며, 특정 사람에 대한 결정도 하지 않는다.",
      "처리 순서는 번역 대조, 용어집 확인, 의견 정리로 매번 같다.",
    ),
    form: {
      monthlyCount: 40,
      minutesPerItem: 30,
      reviewMinutesPerItem: 10,
      inputCharsPerItem: 1600,
      outputCharsPerItem: 500,
      users: 3,
      tool: "Claude 기업용",
      accountType: "enterprise",
      declaredPersonalData: false,
      owner: "F",
      backupOwner: "L",
      desiredScope: "team",
      buildHours: 20,
      maintainHoursPerMonth: 2,
      batchable: false,
    },
    artifacts: null,
  },
  {
    // 미공개 내부 지표를 다룬다. 사람 검토 여부와 채널 자동 게시 여부를 일부러 "미정"으로 남겼다
    // → 두 사실이 "모름"이 되어 확인 필요 항목이 생긴다.
    // 실물 샘플에 사내 호스트·사설 IP가 있고, 전사 범위로 신청해 정보보안팀·플랫폼팀·재무팀 검토가 붙는다.
    id: "case-05",
    title: "서비스 모니터링 경보 요약",
    team: "서비스운영팀",
    applicant: "G (운영 당직 담당)",
    kind: "new",
    description: sentences(
      "모니터링 경보가 하루 30건쯤 오는데 당직자가 경보마다 대시보드와 로그를 열어 원인을 추정하느라 시간이 걸려서, 경보를 받으면 관련 지표를 모아 요약해 주는 봇을 사내 AI 포털로 만들고 싶다.",
      "입력에는 동시 접속자 수와 결제 실패율 같은 미공개 내부 지표와 오류 로그가 들어가고, 이용자 개인정보는 넣지 않는다.",
      "경보마다 봐야 할 지표와 로그가 달라서 조회 순서가 매번 같지는 않다.",
      "요약을 당직자가 먼저 확인한 뒤 채널에 공유할지, 봇이 바로 당직 채널에 올리게 할지는 아직 정하지 못했다.",
      "요약은 사내 당직자만 보고 이용자에게는 나가지 않으며, 서버 상태만 다루므로 특정 사람에 대한 결정은 하지 않는다.",
      "다른 서비스의 당직자들도 같이 쓸 수 있게 전사 공용으로 올리고 싶다.",
    ),
    form: {
      monthlyCount: 900,
      minutesPerItem: 4,
      reviewMinutesPerItem: 1,
      inputCharsPerItem: 1200,
      outputCharsPerItem: 300,
      users: 8,
      tool: "사내 AI 포털",
      accountType: "enterprise",
      declaredPersonalData: false,
      owner: "G",
      backupOwner: "H",
      desiredScope: "org",
      buildHours: 24,
      maintainHoursPerMonth: 4,
      batchable: false,
    },
    artifacts: { prompt: CASE_05_PROMPT, sample: CASE_05_SAMPLE },
  },
  {
    // 미출시 콘텐츠 정보를 다룬다. 대체 담당자를 일부러 비워 두었다.
    id: "case-06",
    title: "신규 아이템 데이터 검수(콘텐츠 QA)",
    team: "콘텐츠운영팀",
    applicant: "I (콘텐츠 QA 담당)",
    kind: "new",
    description: sentences(
      "매달 신규 아이템이 1,500개쯤 등록되는데 출시 전에 이름, 설명문, 가격, 카테고리, 일본어 표기가 등록 규칙에 맞는지 사람이 하나씩 확인하고 있어서, 규칙 위반 후보를 먼저 찾아 주는 봇을 만들고 싶다.",
      "입력은 아직 출시하지 않은 아이템의 데이터 시트라서 미출시 콘텐츠 정보가 들어가고, 이용자 개인정보는 들어가지 않는다.",
      "봇은 오류 후보 목록만 만들고, 담당자가 목록을 확인한 뒤 아이템 관리 도구에서 직접 고친다.",
      "목록은 QA 담당자만 보고 이용자에게는 나가지 않으며, 아이템 데이터만 다루므로 특정 사람에 대한 결정은 하지 않는다.",
      "확인 항목과 순서는 체크리스트로 정해져 있어 매번 같고, 출시 전날 모아서 한꺼번에 돌려도 된다.",
    ),
    form: {
      monthlyCount: 1500,
      minutesPerItem: 5,
      reviewMinutesPerItem: 1,
      inputCharsPerItem: 800,
      outputCharsPerItem: 200,
      users: 4,
      tool: "Claude 기업용",
      accountType: "enterprise",
      declaredPersonalData: false,
      owner: "I",
      backupOwner: "",
      desiredScope: "team",
      buildHours: 20,
      maintainHoursPerMonth: 3,
      batchable: true,
    },
    artifacts: null,
  },
  {
    // 공개 정보만 쓰지만 월 4건이라 절감 시간이 유지보수 시간보다 작다(가치 low, 순절감액 음수).
    id: "case-07",
    title: "경쟁 서비스 업데이트 조사",
    team: "운영기획팀",
    applicant: "J (운영 기획 담당)",
    kind: "new",
    description: sentences(
      "주 1회 경쟁 아바타 서비스 서너 곳의 공지와 스토어 업데이트 내역을 찾아보고 운영 회의용으로 한 장에 정리하는데, 이 조사를 대신해 주는 봇을 만들고 싶다.",
      "입력은 누구나 볼 수 있는 공개 웹 페이지뿐이고 사내 미공개 자료나 이용자 개인정보는 넣지 않는다.",
      "서비스마다 공지 위치와 형식이 달라서 어디를 몇 번 찾아봐야 하는지는 매번 다르다.",
      "정리본은 담당자가 원문 링크와 대조해 확인한 뒤 사내 회의에서만 쓰고 이용자에게는 나가지 않는다.",
      "봇이 다른 시스템에 쓰거나 발송하는 일은 없고 특정 사람에 대한 결정도 하지 않는다.",
      "한 달에 네 번, 한 번에 한 시간쯤 걸리는 일이다.",
    ),
    form: {
      monthlyCount: 4,
      minutesPerItem: 60,
      reviewMinutesPerItem: 20,
      inputCharsPerItem: 12000,
      outputCharsPerItem: 1500,
      users: 1,
      tool: "Claude 기업용",
      accountType: "enterprise",
      declaredPersonalData: false,
      owner: "J",
      backupOwner: "M",
      desiredScope: "team",
      buildHours: 16,
      maintainHoursPerMonth: 3,
      batchable: true,
    },
    artifacts: null,
  },
  {
    // 단일 호출 대조 건: 입력 1개 → 출력 1개의 고정 경로.
    id: "case-08",
    title: "업데이트 공지 초안 작성",
    team: "서비스운영팀",
    applicant: "L (공지 담당)",
    kind: "new",
    description: sentences(
      "업데이트 때마다 개발팀이 주는 변경 사항 목록을 보고 공지 초안을 쓰는데, 공지 양식이 정해져 있어서 목록을 넣으면 양식에 맞춘 초안이 나오게 하고 싶다.",
      "입력은 변경 사항 목록 하나, 출력은 공지 초안 하나이고 중간에 따로 찾아보거나 갈라지는 단계가 없어 매번 같은 경로다.",
      "변경 사항 목록에는 아직 공개하지 않은 업데이트 내용이 들어 있고, 이용자 개인정보는 없다.",
      "초안은 공지 담당자가 읽고 고친 뒤 공지 관리 도구에 직접 올리며, 올린 공지는 이용자에게 그대로 보인다.",
      "봇이 공지를 직접 게시하지는 않고 특정 사람에 대한 결정도 하지 않는다.",
    ),
    form: {
      monthlyCount: 60,
      minutesPerItem: 35,
      reviewMinutesPerItem: 8,
      inputCharsPerItem: 700,
      outputCharsPerItem: 900,
      users: 2,
      tool: "사내 AI 포털",
      accountType: "enterprise",
      declaredPersonalData: false,
      owner: "L",
      backupOwner: "F",
      desiredScope: "team",
      buildHours: 4,
      maintainHoursPerMonth: 1,
      batchable: false,
    },
    artifacts: null,
  },
];

// ── 기존 봇 대장 6건 ─────────────────────────────────────────
export const REGISTRY = [
  {
    // case-04 와는 사실상 같은 기능(duplicate). case-01 과 일부 겹치는(partial) 봇은 reg-02 다.
    id: "reg-01",
    name: "번역 검수 봇",
    team: "현지화팀",
    owner: "K",
    tool: "Claude 기업용",
    accountType: "enterprise",
    tier: 2,
    scope: "team",
    description:
      "게임 내 문구, 공지, 이벤트 안내의 한국어 원문과 일본어·영어 번역문을 대조해 오역과 누락을 찾고, 서비스 용어가 용어집 표기와 맞는지와 경어체가 일관된지 확인해 검수 의견을 낸다. 게시 전 문구를 다뤄 Tier 2로 등록했다. 다른 팀도 현지화팀에 요청하면 같이 쓸 수 있다.",
    steps: ["번역 대조", "용어집 확인", "경어체·톤 점검", "검수 의견 정리"],
  },
  {
    id: "reg-02",
    name: "일본어 문의 번역 봇",
    team: "현지화팀",
    owner: "N",
    tool: "Claude 기업용",
    accountType: "enterprise",
    tier: 2,
    scope: "team",
    description:
      "일본 이용자 문의를 한국어로 번역하고 문의 유형 태그를 붙여 상담원에게 넘긴다. 문의 본문은 개인정보를 가린 뒤 입력한다. 답변은 쓰지 않는다.",
    steps: ["일본어 문의 번역", "문의 유형 분류"],
  },
  {
    id: "reg-03",
    name: "운영 회의록 정리 봇",
    team: "운영기획팀",
    owner: "P",
    tool: "사내 AI 포털",
    accountType: "enterprise",
    tier: 2,
    scope: "org",
    description:
      "운영 회의 메모를 받아 결정 사항과 할 일 목록으로 정리한다. 회의 내용에 미공개 일정이 들어 있어 Tier 2로 등록했다. 정리본은 회의 주관자가 확인한 뒤 공유한다.",
    steps: ["회의 메모 정리", "결정 사항 추출", "할 일 목록 작성"],
  },
  {
    id: "reg-04",
    name: "환불 요청 사전 점검 봇",
    team: "결제운영팀",
    owner: "Q",
    tool: "Claude 기업용",
    accountType: "enterprise",
    tier: 2,
    scope: "team",
    description:
      "환불 요청서에 필요한 항목이 빠지지 않았는지 확인하고 환불 정책에서 해당하는 조항을 찾아 표시한다. 환불 승인과 거절은 결제 담당자가 한다. 요청서의 계정 정보는 가린 뒤 넣는다.",
    steps: ["요청서 누락 항목 확인", "환불 정책 조항 찾기", "담당자 검토 메모 작성"],
  },
  {
    id: "reg-05",
    name: "아이템 설명문 초안 봇",
    team: "콘텐츠운영팀",
    owner: "R",
    tool: "Claude 기업용",
    accountType: "enterprise",
    tier: 2,
    scope: "team",
    description:
      "신규 아이템의 이름과 속성을 받아 상점에 표시할 한국어 설명문 초안을 쓴다. 미출시 아이템을 다뤄 Tier 2로 등록했다. 초안은 콘텐츠 담당자가 고친 뒤 등록한다.",
    steps: ["아이템 속성 읽기", "설명문 초안 작성", "금칙어 확인"],
  },
  {
    id: "reg-06",
    name: "주간 운영 지표 보고서 봇",
    team: "운영기획팀",
    owner: "S",
    tool: "사내 AI 포털",
    accountType: "enterprise",
    tier: 2,
    scope: "org",
    description:
      "매주 월요일에 지난주 운영 지표 표를 받아 전주 대비 변화를 계산하고 보고서 문단을 쓴다. 실시간 경보는 다루지 않는다. 보고서는 운영기획 담당자가 확인한 뒤 배포한다.",
    steps: ["지표 표 읽기", "전주 대비 변화 계산", "보고서 문단 작성"],
  },
];

// ── 승인 도구 목록(계약서 3.2절 기본값과 같다) ───────────────
export const APPROVED_TOOLS = ["Claude 기업용", "사내 AI 포털"];

// 접수 후 지난 날 수(가상의 설정). 심사 큐에서 오래 기다린 건을 알아보는 데만 쓴다.
export const RECEIVED_DAYS_AGO = {
  "case-01": 9,
  "case-02": 8,
  "case-03": 7,
  "case-04": 6,
  "case-05": 5,
  "case-06": 3,
  "case-07": 2,
  "case-08": 1,
};
