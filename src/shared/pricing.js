// 모델 단가표와 가정값. 수치의 출처와 실측 방법은 docs/sources.md 끝부분에 적었다.
//
// 단가 기준: Amazon Bedrock, 시드니(ap-southeast-2) 리전, 호주 지역 추론 프로필(au.)의 온디맨드 단가.
// AWS 가격 목록(Price List)에서 "Regional" / "Regional CRIS"로 표기된 행이며 100만 토큰당 USD다.
// 같은 모델의 전역 프로필(global.) 단가는 Sonnet 4.6 입력 3.00·출력 15.00, Haiku 4.5 입력 1.00·출력 5.00 이고,
// 지역 프로필은 여기에 10%가 더 붙는다. 서버(계약서 5절)가 au. 프로필을 쓰므로 할증된 값을 넣었다.
const PRICE_LIST_URL =
  "https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonBedrockFoundationModels/current/ap-southeast-2/index.json";

export const PRICING = [
  { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", inputPerM: 3.3, outputPerM: 16.5, source: PRICE_LIST_URL, checkedAt: "2026-12-13" },
  { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", inputPerM: 1.1, outputPerM: 5.5, source: PRICE_LIST_URL, checkedAt: "2026-12-13" },
];

// 배치 추론 할인율. 0.5는 "온디맨드 단가의 절반"을 뜻한다.
// AWS 가격 목록의 배치 행이 온디맨드의 정확히 절반이다(Sonnet 4.6 지역 입력 1.65·출력 8.25, Haiku 4.5 지역 입력 0.55·출력 2.75).
export const BATCH_DISCOUNT = 0.5;

// 단가 기준을 화면에 보여 줄 때 쓰는 설명 문장.
export const PRICING_NOTE =
  "Amazon Bedrock 시드니 리전(ap-southeast-2), 호주 지역 추론 프로필(au.) 온디맨드 단가(100만 토큰당 USD). 전역 프로필보다 10% 높다. AWS 가격 목록 2026-12-12 게시분을 2026-12-13에 확인.";

export const DEFAULT_ASSUMPTIONS = {
  hourlyKrw: 30000,
  usdKrw: 1317,
  tokensPerChar: 1.1,
  safetyFactor: 1.3,
  pricing: PRICING,
  approvedTools: ["Claude 기업용", "사내 AI 포털"],
};

export const ASSUMPTION_NOTES = {
  hourlyKrw: "가정값",
  usdKrw:
    "2026-12-04 기준 1달러 = 1,317.46원을 원 단위로 반올림(미국 연방준비제도 H.10 환율 통계, 2026-12-07 발표, 2026-12-13 확인)",
  tokensPerChar:
    "2026-12-13 실측. Bedrock Converse로 Claude Haiku 4.5(au. 프로필)에 합성 문장을 보내 usage.inputTokens를 글자 수로 나눔: 한국어 506자 525토큰(1.04), 일본어 529자 479토큰(0.91). 큰 값을 소수 둘째 자리에서 올림",
  safetyFactor: "가정값",
};
