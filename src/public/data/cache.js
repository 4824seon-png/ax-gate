// 생성 파일: scripts/build-cache.mjs가 만든다. 직접 고치지 않는다.
// 시드 건의 사전 계산 결과. 실시간 호출이 실패하면 화면이 이 값을 쓰고 "사전 계산 결과"라고 표시한다.
export const CACHE = {
  "case-01": {
    "extract": {
      "summary": "일본 이용자 문의를 번역·분류하고 일본어 답변 초안을 생성해 담당자가 검토 후 발송하는 CS 보조 봇",
      "steps": [
        {
          "name": "문의 입력",
          "detail": "담당자가 일본어 문의 원문을 스크립트에 붙여 넣는다",
          "mode": "human_only",
          "reason": "사람이 직접 문의 텍스트를 복사해 입력하는 행위"
        },
        {
          "name": "한국어 번역",
          "detail": "봇이 일본어 문의를 한국어로 번역한다",
          "mode": "auto",
          "reason": "정해진 순서대로 처리되며 담당자 확인 전 단계"
        },
        {
          "name": "유형 분류",
          "detail": "봇이 문의를 결제·계정·아이템 등 6개 유형 중 하나로 분류한다",
          "mode": "auto",
          "reason": "정해진 분류 규칙에 따라 자동 처리되는 단계"
        },
        {
          "name": "답변 초안 작성",
          "detail": "봇이 유형별 템플릿을 선택해 일본어 경어체 답변 초안을 생성한다",
          "mode": "human_review",
          "reason": "초안이 이용자에게 전달되므로 담당자 확인 후 발송"
        },
        {
          "name": "초안 검토·수정",
          "detail": "담당자가 답변 초안과 확인 필요 사항을 검토하고 필요 시 수정한다",
          "mode": "human_only",
          "reason": "사람이 AI 결과를 읽고 직접 판단·수정하는 단계"
        },
        {
          "name": "답변 발송",
          "detail": "담당자가 문의 관리 도구에서 직접 답변을 발송한다",
          "mode": "human_only",
          "reason": "봇이 발송하지 않고 담당자가 시스템에서 직접 수행"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "yes",
          "quote": "引き継ぎコードが届きません。[가림:이메일] に再送してください。",
          "source": "sample",
          "verified": true
        },
        "unreleased_data": {
          "value": "unknown",
          "quote": "",
          "source": "none",
          "verified": false
        },
        "customer_facing": {
          "value": "yes",
          "quote": "答変初안을 담당자가 확인한 뒤 발송한다",
          "source": "description",
          "verified": false
        },
        "human_review": {
          "value": "yes",
          "quote": "답변 초안을 담당자가 확인한 뒤 발송한다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 담당자 확인 후 발송한다고 직접 명시하여 답을 뒷받침함."
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇은 초안만 만들고 발송은 담당자가 문의 관리 도구에서 직접 하며",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 봇은 초안만 만들고 발송은 담당자가 직접 한다고 명시함."
        },
        "decides_about_people": {
          "value": "no",
          "quote": "환불이나 계정 제재 같은 결정은 봇이 하지 않는다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 환불·제재 결정은 봇이 하지 않는다고 직접 말함."
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 6827,
        "outputTokens": 1308,
        "latencyMs": 11186,
        "cached": true,
        "verify": {
          "checked": 3,
          "rejected": 0,
          "inputTokens": 1811,
          "outputTokens": 234,
          "latencyMs": 2221
        }
      }
    },
    "registry": {
      "matches": [
        {
          "registryId": "reg-02",
          "overlap": "partial",
          "overlappingSteps": [
            "한국어 번역",
            "유형 분류"
          ],
          "reason": "양쪽 모두 일본어 이용자 문의를 한국어로 번역하고 문의 유형을 분류하는 단계를 수행한다."
        }
      ],
      "recommendation": "merge",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4143,
        "outputTokens": 170,
        "latencyMs": 2291,
        "cached": true
      }
    },
    "documents": {
      "summary": "CS운영팀의 '일본어 문의 답변 초안 봇' 팀 승격 신청에 대해 조건부 승격 판정을 내렸습니다. 개인 API 키 사용 및 샘플 12행에서 이메일 형식의 개인정보가 탐지되어 Tier 3 등급이 부여되었습니다. 승격을 위해서는 기업용 계정 전환, 대체 담당자 지정, 입력 전 개인정보 가리기 적용, 개인정보 처리위탁·국외이전 해당 여부 확인, 겹치는 단계의 통합 협의, 월 비용 상한과 비용 부담 부서 지정이 필요하며, 기업용 계정 전환 전까지 사용을 중지해야 합니다.",
      "requests": [
        {
          "departmentId": "security",
          "name": "정보보안팀",
          "message": "'일본어 문의 답변 초안 봇' 팀 승격 신청(신청 팀: CS운영팀)과 관련하여, 프롬프트·스크립트에 키가 적혀 있고 개인 API 키를 사용하고 있어 정보보안팀의 확인이 필요합니다. 프롬프트 2행에서 키 형식이 탐지되었으므로, 해당 키의 즉시 폐기·재발급 및 사용 기록 확인을 요청드립니다. 아울러 기업용 계정으로의 전환 일정과 전환 완료 전까지의 사용 범위에 대해서도 검토해 주시기 바랍니다. 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        },
        {
          "departmentId": "privacy",
          "name": "개인정보보호 담당(법무팀)",
          "message": "'일본어 문의 답변 초안 봇' 팀 승격 신청(신청 팀: CS운영팀)과 관련하여, 정규식 검사에서 개인정보가 탐지(샘플 12행에서 이메일 형식 탐지)되었으나 신청서에는 '개인정보 없음'으로 신고되어 있어 개인정보보호 담당(법무팀)의 확인이 필요합니다. 입력 전 개인정보 가리기 적용 여부, 개인정보 처리위탁·국외이전 해당 여부, 그리고 개인 계정·키로 이미 보낸 데이터의 범위와 제공사의 보관·학습 사용 설정 확인을 요청드립니다. 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        },
        {
          "departmentId": "cs_policy",
          "name": "CS정책팀",
          "message": "'일본어 문의 답변 초안 봇' 팀 승격 신청(신청 팀: CS운영팀)과 관련하여, 본 봇의 산출물인 일본어 답변 초안이 담당자 검토 후 이용자에게 발송되므로 CS정책팀의 확인이 필요합니다. 이용자 대상 문구 기준(확정할 수 없는 약속 금지 등 포함) 적합 여부와, 발송 전 검토 책임자 지정 현황을 확인해 주시기 바랍니다. 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        },
        {
          "departmentId": "owner:reg-02",
          "name": "현지화팀(일본어 문의 번역 봇 소유)",
          "message": "'일본어 문의 답변 초안 봇' 팀 승격 신청(신청 팀: CS운영팀)과 관련하여, 현지화팀이 소유한 '일본어 문의 번역 봇'과 한국어 번역 및 유형 분류 단계가 겹쳐 현지화팀의 협의가 필요합니다. 두 봇의 겹치는 단계(한국어 번역, 유형 분류)를 통합하거나 공동 운영하는 방안에 대해 검토해 주시기 바라며, 대장 대조 결과 통합(merge) 운영이 권고된 상태입니다. 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3944,
        "outputTokens": 1548,
        "latencyMs": 9948,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T06:41:44.712Z"
  },
  "case-02": {
    "extract": {
      "summary": "신고된 채팅을 유형·제재 수위로 1차 분류하여 운영자의 제재 결정을 보조하는 봇",
      "steps": [
        {
          "name": "채팅 입력",
          "detail": "운영자가 신고 화면에서 채팅 본문과 계정 ID를 복사해 봇에 붙여 넣는다",
          "mode": "human_only",
          "reason": "사람이 직접 자료를 복사·입력하는 단계"
        },
        {
          "name": "유형 분류",
          "detail": "봇이 욕설·스토킹·광고·사칭 등 5개 유형 중 하나로 자동 분류한다",
          "mode": "human_review",
          "reason": "분류 결과가 운영자의 제재 결정에 사용되므로 사람 확인이 필요"
        },
        {
          "name": "근거 문장 표시",
          "detail": "봇이 판단 근거가 된 채팅 문장을 그대로 출력한다",
          "mode": "human_review",
          "reason": "근거 표시도 분류 결과물의 일부로 운영자가 검토해야 함"
        },
        {
          "name": "제재 수위 제안",
          "detail": "봇이 운영 정책표에 따라 주의~운영자 정밀 검토 중 수위를 제안한다",
          "mode": "human_review",
          "reason": "제안 수위는 참고용이며 최종 결정은 운영자가 내림"
        },
        {
          "name": "최종 제재 결정",
          "detail": "운영자가 봇의 제안을 보고 제재 여부와 수위를 직접 최종 결정한다",
          "mode": "human_only",
          "reason": "최종 결정은 사람이 직접 내리는 단계"
        },
        {
          "name": "제재 적용",
          "detail": "운영자가 운영 도구에서 직접 제재를 적용한다. 봇은 운영 도구와 미연결",
          "mode": "human_only",
          "reason": "봇이 운영 도구에 연결되지 않아 사람이 직접 실행하는 단계"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "yes",
          "quote": "신고 화면에서 채팅 본문과 신고 대상의 계정 ID를 복사해 넣는다",
          "source": "description",
          "verified": true
        },
        "unreleased_data": {
          "value": "no",
          "quote": "분류 결과는 운영자만 보는 내부 검토 자료라서 이용자에게는 보이지 않는다",
          "source": "description",
          "verified": true,
          "supported": false,
          "supportReason": "인용문은 분류 결과의 공개 범위를 말할 뿐, 미공개 사내 정보 취급 여부를 말하지 않는다."
        },
        "customer_facing": {
          "value": "no",
          "quote": "분류 결과는 운영자만 보는 내부 검토 자료라서 이용자에게는 보이지 않는다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 산출물이 이용자에게 보이지 않고 운영자 내부에만 머문다고 직접 말한다."
        },
        "human_review": {
          "value": "yes",
          "quote": "봇은 유형과 제재 수위를 제안만 하고 최종 결정은 운영자가 한다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 봇은 제안만 하고 최종 결정은 운영자가 한다고 직접 말한다."
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "제재 적용은 운영자가 운영 도구에서 직접 하며 봇은 운영 도구에 연결되어 있지 않다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 봇은 운영 도구에 연결되어 있지 않아 직접 제재를 적용하지 않는다고 명시한다."
        },
        "decides_about_people": {
          "value": "no",
          "quote": "봇은 유형과 제재 수위를 제안만 하고 최종 결정은 운영자가 한다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 봇은 제안만 하고 최종 결정은 운영자가 한다고 직접 말한다."
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 7061,
        "outputTokens": 1626,
        "latencyMs": 11017,
        "cached": true,
        "verify": {
          "checked": 5,
          "rejected": 1,
          "inputTokens": 2094,
          "outputTokens": 409,
          "latencyMs": 3274
        }
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4170,
        "outputTokens": 159,
        "latencyMs": 2686,
        "cached": true
      }
    },
    "documents": {
      "summary": "신고 채팅 1차 분류 봇(커뮤니티운영팀)은 개인정보를 입력으로 다루고 미공개 사내 정보 취급 여부가 확인되지 않아 보안 등급 Tier 2로 분류되었으며, 판정은 \"파일럿 한정\"입니다. 승격을 위해서는 입력 전 개인정보 가리기 적용, 개인정보 처리위탁·국외이전 해당 여부 확인, 월 비용 상한 및 비용 부담 부서 지정이 필요합니다. 월 AI 비용은 13,716원, 월 순절감액은 1,896,284원이며 회수 기간은 0.2개월로 산정되었습니다.",
      "requests": [
        {
          "departmentId": "privacy",
          "name": "개인정보보호 담당(법무팀)",
          "message": "신고 채팅 1차 분류 봇(신청 팀: 커뮤니티운영팀) 심사 건과 관련하여, 해당 봇이 신고 화면의 채팅 본문 및 계정 ID 등 개인정보를 입력으로 다루므로 개인정보보호 담당(법무팀)의 검토를 요청드립니다. 운영자가 신고 화면에서 채팅 본문과 계정 ID를 복사하여 봇에 붙여 넣는 구조로, 승격 조건에 따라 입력 전 개인정보 가리기 적용 여부의 확인이 필요합니다. 아울러 Claude 기업용 도구 사용에 따른 개인정보 처리위탁 및 국외이전 해당 여부도 확인하여 주시기 바랍니다. 검토 후 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신하여 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3037,
        "outputTokens": 653,
        "latencyMs": 5252,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T06:42:03.674Z"
  },
  "case-03": {
    "extract": {
      "summary": "앱·플레이 스토어 공개 리뷰를 주 1회 수집해 주제·감정 태그 및 주간 요약을 만들어 사내 회의 자료로 활용하는 봇",
      "steps": [
        {
          "name": "리뷰 수집",
          "detail": "앱·플레이 스토어 공개 리뷰를 주 1회 내려받음(닉네임 제외)",
          "mode": "human_only",
          "reason": "리뷰 다운로드 및 닉네임 제거는 사람이 직접 수행하는 준비 작업"
        },
        {
          "name": "주제·감정 태그",
          "detail": "리뷰 1건씩 주제 6개 중 하나와 긍정/부정/중립 감정을 태그",
          "mode": "auto",
          "reason": "정해진 분류 규칙에 따라 봇이 처리하며 결과가 사람 확인 없이 집계로 넘어가도 됨"
        },
        {
          "name": "한 줄 요약 생성",
          "detail": "각 리뷰의 요지를 한국어 한 문장으로 요약",
          "mode": "auto",
          "reason": "주제·감정 태그와 연속되는 봇 처리 단계로 사람 개입 없이 초안 생성"
        },
        {
          "name": "주간 요약 작성",
          "detail": "태그·요약된 리뷰 전체를 취합해 주간 회의용 요약문 초안 생성",
          "mode": "human_review",
          "reason": "담당자가 원문 리뷰와 대조 확인 후 사용하므로 사람 검토가 필수"
        },
        {
          "name": "담당자 검토",
          "detail": "담당자가 요약 초안을 원문 리뷰와 대조해 정확성 확인 및 수정",
          "mode": "human_only",
          "reason": "사람이 직접 확인·수정하는 단계로 AI가 하지 않는 작업"
        },
        {
          "name": "회의 자료 공유",
          "detail": "검토 완료된 요약을 사내 주간 회의 자료로 배포",
          "mode": "human_only",
          "reason": "최종 공유·게시는 사람이 직접 수행"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "입력은 누구나 볼 수 있는 공개 리뷰 본문뿐이고 작성자 닉네임은 내려받을 때 빼며",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 작성자 닉네임을 제거하고 공개 리뷰 본문만 사용한다고 직접 말한다."
        },
        "unreleased_data": {
          "value": "no",
          "quote": "미공개 사내 자료는 넣지 않는다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 미공개 사내 자료를 넣지 않는다고 직접 말한다."
        },
        "customer_facing": {
          "value": "no",
          "quote": "요약은 사내 주간 회의 자료로만 쓰고 이용자에게는 나가지 않는다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 요약은 사내 회의 자료로만 쓰고 이용자에게 나가지 않는다고 직접 말한다."
        },
        "human_review": {
          "value": "yes",
          "quote": "회의 전에 담당자가 요약을 읽고 원문 리뷰와 맞는지 확인한 뒤 공유한다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 담당자가 요약을 확인한 뒤 공유한다고 직접 말한다."
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇은 요약 글만 만들 뿐 다른 시스템에 쓰거나 리뷰에 답글을 다는 일은 하지 않고",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 봇은 요약만 만들 뿐 다른 시스템에 쓰거나 답글을 달지 않는다고 직접 말한다."
        },
        "decides_about_people": {
          "value": "no",
          "quote": "특정 이용자에 대한 판단이나 조치도 하지 않는다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 특정 이용자에 대한 판단이나 조치를 하지 않는다고 직접 말한다."
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 7284,
        "outputTokens": 1719,
        "latencyMs": 12049,
        "cached": true,
        "verify": {
          "checked": 6,
          "rejected": 0,
          "inputTokens": 2205,
          "outputTokens": 467,
          "latencyMs": 3104
        }
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4258,
        "outputTokens": 202,
        "latencyMs": 2860,
        "cached": true
      }
    },
    "documents": {
      "summary": "스토어 리뷰 VOC 주간 요약 건은 보안 등급 Tier 1로 팀 승격(promote) 판정을 받았습니다. 입력이 공개 리뷰 본문에 한정되고 등급을 올리는 위험 요소가 없으며, 승인 도구인 Claude 기업용을 기업용 계정으로 사용합니다. 승격 조건으로 월 비용 상한 및 비용 부담 부서 지정이 필요합니다.",
      "requests": [],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2977,
        "outputTokens": 209,
        "latencyMs": 2455,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T06:42:21.045Z"
  },
  "case-04": {
    "extract": {
      "summary": "한국어 공지 원문과 번역문을 대조해 오역·누락·용어 불일치를 찾아 검수 의견을 내는 봇",
      "steps": [
        {
          "name": "원문·번역 입력",
          "detail": "공지 담당자가 한국어 원문과 번역문을 봇에 붙여 넣는다",
          "mode": "human_only",
          "reason": "자료를 봇에 입력하는 행위로 사람이 직접 수행한다"
        },
        {
          "name": "번역 대조",
          "detail": "봇이 원문과 번역문을 비교해 오역·누락 후보를 추출한다",
          "mode": "human_review",
          "reason": "봇이 초안(검수 의견)을 생성하며, 이후 사람이 확인한다"
        },
        {
          "name": "용어집 확인",
          "detail": "봇이 번역문의 서비스 용어가 용어집 표기와 일치하는지 점검한다",
          "mode": "human_review",
          "reason": "봇이 의견을 생성하며, 사람 검토 전에는 반영되지 않는다"
        },
        {
          "name": "검수 의견 정리",
          "detail": "봇이 대조·용어 확인 결과를 종합해 검수 의견서를 작성한다",
          "mode": "human_review",
          "reason": "최종 산출물을 봇이 생성하고 담당자가 검토 후 활용한다"
        },
        {
          "name": "번역문 수정",
          "detail": "공지 담당자가 검수 의견을 읽고 번역문을 직접 수정한다",
          "mode": "human_only",
          "reason": "사람이 AI 결과를 보고 직접 고치는 단계다"
        },
        {
          "name": "공지 게시",
          "detail": "담당자가 최종 번역문을 직접 플랫폼에 게시한다",
          "mode": "human_only",
          "reason": "봇이 시스템에 쓰지 않으며 사람이 직접 발행한다"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "이용자 개인정보는 없다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 이용자 개인정보가 없다고 직접 말하므로 답(no)을 뒷받침한다."
        },
        "unreleased_data": {
          "value": "yes",
          "quote": "공지 원문에는 게시 전이라 아직 공개하지 않은 업데이트 내용이 들어 있고",
          "source": "description",
          "verified": true
        },
        "customer_facing": {
          "value": "no",
          "quote": "검수 의견은 사내에서만 보고 이용자에게는 나가지 않으며",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 검수 의견은 사내에서만 보고 이용자에게 나가지 않는다고 직접 말한다."
        },
        "human_review": {
          "value": "yes",
          "quote": "검수 의견은 공지 담당자가 읽고 번역문을 직접 고치며",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 담당자가 읽고 번역문을 직접 고친다고 하여 사람의 검토를 직접 말한다."
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇이 공지를 게시하거나 다른 시스템을 고치지는 않는다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 봇이 공지 게시나 시스템 수정을 하지 않는다고 직접 말한다."
        },
        "decides_about_people": {
          "value": "no",
          "quote": "특정 사람에 대한 결정도 하지 않는다",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 특정 사람에 대한 결정도 하지 않는다고 직접 말한다."
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 6307,
        "outputTokens": 1502,
        "latencyMs": 10447,
        "cached": true,
        "verify": {
          "checked": 5,
          "rejected": 0,
          "inputTokens": 2029,
          "outputTokens": 386,
          "latencyMs": 3110
        }
      }
    },
    "registry": {
      "matches": [
        {
          "registryId": "reg-01",
          "overlap": "duplicate",
          "overlappingSteps": [
            "번역 대조",
            "용어집 확인",
            "검수 의견 정리"
          ],
          "reason": "번역 대조·용어집 확인·검수 의견 정리 세 단계가 한국어 원문과 번역문을 입력받아 오역·누락·용어 불일치를 찾아 의견을 내는 동일한 작업이다."
        }
      ],
      "recommendation": "reuse",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4146,
        "outputTokens": 210,
        "latencyMs": 2616,
        "cached": true
      }
    },
    "documents": {
      "summary": "판정은 '기존 봇으로 통합 (merge)'으로, 현지화팀 소유의 번역 검수 봇(reg-01)과 번역 대조·용어집 확인·검수 의견 정리 세 단계가 중복되기 때문입니다. 미공개 사내 정보를 다루어 보안 등급은 Tier 2로 분류됩니다. 승격 조건으로 월 비용 상한과 비용 부담 부서 지정이 필요합니다.",
      "requests": [
        {
          "departmentId": "owner:reg-01",
          "name": "현지화팀(번역 검수 봇 소유)",
          "message": "다국어 공지 검수 건(신청 팀: 서비스운영팀)과 관련하여, 현지화팀 소유의 번역 검수 봇(reg-01)이 동일한 기능(번역 대조·용어집 확인·검수 의견 정리)을 수행하고 있어 통합 또는 공동 운영 검토를 요청드립니다. 서비스운영팀이 기존 번역 검수 봇을 공동으로 사용할 수 있는지, 그리고 공동 운영 시 월 비용 상한 및 비용 부담 부서 지정 방안을 함께 검토해 주시기 바랍니다. 기존 봇 설명에 '다른 팀도 현지화팀에 요청하면 같이 쓸 수 있다'고 기재되어 있으나, 실제 공동 운영 조건과 절차를 공식 확인해 주시기 바랍니다. AX 추진팀 심사 담당으로부터 승인, 조건부 승인(조건 포함), 또는 반려(이유 포함) 회신을 부탁드립니다.",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3340,
        "outputTokens": 592,
        "latencyMs": 5383,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T06:42:39.496Z"
  },
  "case-05": {
    "extract": {
      "summary": "모니터링 경보 수신 시 관련 지표·로그를 자동 요약해 당직자의 원인 파악을 지원하는 봇",
      "steps": [
        {
          "name": "경보 수신",
          "detail": "모니터링 시스템에서 경보 1건이 발생하면 당직자가 관련 지표·로그를 수집",
          "mode": "human_only",
          "reason": "지표·로그 수집 및 봇 입력은 당직자가 직접 수행"
        },
        {
          "name": "요약 생성",
          "detail": "봇이 경보·지표·로그를 받아 증상·원인 후보·확인 순서를 초안으로 생성",
          "mode": "human_review",
          "reason": "AI가 초안을 만들지만 채널 공유 전 사람이 확인하는 흐름이 검토 중"
        },
        {
          "name": "당직자 검토",
          "detail": "당직자가 요약 초안을 읽고 내용을 확인·수정",
          "mode": "human_only",
          "reason": "AI 산출물을 사람이 검토하는 단계로 AI가 하는 일 없음"
        },
        {
          "name": "채널 공유",
          "detail": "검토된 요약을 당직 채널에 올릴지 여부 및 방법 결정·공유",
          "mode": "human_only",
          "reason": "공유 여부·방식이 미결정이며 최종 발송은 사람 또는 봇 중 확정 전"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "이용자 개인정보는 넣지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 이용자 개인정보를 입력으로 넣지 않는다고 직접 명시한다."
        },
        "unreleased_data": {
          "value": "yes",
          "quote": "입력에는 동시 접속자 수와 결제 실패율 같은 미공개 내부 지표와 오류 로그가 들어가고",
          "source": "description",
          "verified": true
        },
        "customer_facing": {
          "value": "no",
          "quote": "요약은 사내 당직자만 보고 이용자에게는 나가지 않으며",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 요약이 사내 당직자만 보고 이용자에게 나가지 않는다고 직접 명시한다."
        },
        "human_review": {
          "value": "unknown",
          "quote": "요약을 당직자가 먼저 확인한 뒤 채널에 공유할지, 봇이 바로 당직 채널에 올리게 할지는 아직 정하지 못했다.",
          "source": "description",
          "verified": true
        },
        "writes_to_systems": {
          "value": "unknown",
          "quote": "요약을 당직자가 먼저 확인한 뒤 채널에 공유할지, 봇이 바로 당직 채널에 올리게 할지는 아직 정하지 못했다.",
          "source": "description",
          "verified": true
        },
        "decides_about_people": {
          "value": "no",
          "quote": "서버 상태만 다루므로 특정 사람에 대한 결정은 하지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 서버 상태만 다루므로 특정 사람에 대한 결정이 없다고 직접 명시한다."
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 6560,
        "outputTokens": 1219,
        "latencyMs": 9511,
        "cached": true,
        "verify": {
          "checked": 3,
          "rejected": 0,
          "inputTokens": 1799,
          "outputTokens": 247,
          "latencyMs": 2203
        }
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4125,
        "outputTokens": 189,
        "latencyMs": 2589,
        "cached": true
      }
    },
    "documents": {
      "summary": "서비스운영팀의 '서비스 모니터링 경보 요약' 봇은 조건부 승격 판정을 받았습니다. 샘플 1·3·5·7행에서 사내 인프라 정보 형식이 탐지되었고, 자동 실행 범위 및 사람 검토 여부가 확인되지 않아 Tier 3 보안 등급이 적용되었습니다. 승격을 위해서는 인프라 정보 마스킹, 월 비용 상한·부담 부서 지정, 사용 기록 보관 및 월 1회 품질 점검, 전사 배포 전 정보보안팀 정식 승인 등의 조건을 충족해야 합니다.",
      "requests": [
        {
          "departmentId": "security",
          "name": "정보보안팀",
          "message": "'서비스 모니터링 경보 요약' 건(신청 팀: 서비스운영팀)과 관련하여, 입력에 사내 인프라 정보가 포함되어 있고 자동 실행 범위 및 사람 개입 여부가 불명확하며 전사 배포를 신청하였기에 정보보안팀의 확인을 요청드립니다. 샘플 1·3·5·7행에서 사내 인프라 정보 형식이 탐지되었으므로, 해당 정보가 외부 모델로 전송되지 않도록 차단하는 방법을 확인해 주시기 바랍니다. 또한 자동 실행 범위와 사람 승인 지점(당직자 검토 단계 포함)을 검토해 주시기 바랍니다. 전사 배포에 필요한 정식 승인(접근 권한 범위, 사용 기록 보관 기간 포함)도 함께 검토 부탁드립니다. 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        },
        {
          "departmentId": "platform",
          "name": "플랫폼·인프라팀",
          "message": "'서비스 모니터링 경보 요약' 건(신청 팀: 서비스운영팀)과 관련하여, 봇이 다른 시스템에 쓰기 작업을 수행하는지 확인되지 않아 플랫폼·인프라팀의 확인을 요청드립니다. 연동 계정에 쓰기 권한이 부여되어 있을 경우, 실제 필요한 범위로 권한을 제한해 주시기 바랍니다. 또한 봇이 잘못 실행되었을 때 원상 복구할 수 있는 방법을 확인하고 절차를 마련해 주시기 바랍니다. 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        },
        {
          "departmentId": "finance",
          "name": "재무팀",
          "message": "'서비스 모니터링 경보 요약' 건(신청 팀: 서비스운영팀)과 관련하여, 전사 범위 배포로 비용 부담 부서를 지정해야 하므로 재무팀의 확인을 요청드립니다. 해당 봇의 월 AI 비용은 9,904원이며, 승격 조건에 따라 월 비용 상한을 설정해야 합니다. 비용을 부담할 부서와 해당 예산 항목을 지정해 주시기 바랍니다. 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3504,
        "outputTokens": 1275,
        "latencyMs": 8961,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T06:43:00.567Z"
  },
  "case-06": {
    "extract": {
      "summary": "신규 아이템 출시 전 이름·설명문·가격·카테고리·일본어 표기의 규칙 위반 후보를 AI가 먼저 추출해 담당자 검수를 보조한다.",
      "steps": [
        {
          "name": "데이터 시트 입력",
          "detail": "담당자가 미출시 아이템 데이터 시트를 봇에 붙여 넣거나 업로드한다.",
          "mode": "human_only",
          "reason": "사람이 직접 자료를 봇에 입력하는 단계이므로 human_only."
        },
        {
          "name": "규칙 위반 후보 추출",
          "detail": "봇이 체크리스트 기준으로 이름·설명문·가격·카테고리·일본어 표기 오류 후보를 찾아 목록을 생성한다.",
          "mode": "human_review",
          "reason": "AI가 초안(오류 후보 목록)을 만들고 담당자가 반드시 확인한 뒤 사용하므로 human_review."
        },
        {
          "name": "오류 목록 검토",
          "detail": "QA 담당자가 봇이 만든 오류 후보 목록을 읽고 실제 오류 여부를 판단한다.",
          "mode": "human_only",
          "reason": "사람이 AI 결과를 읽고 판단하는 단계이므로 human_only."
        },
        {
          "name": "아이템 데이터 수정",
          "detail": "담당자가 아이템 관리 도구에서 직접 오류를 수정한다.",
          "mode": "human_only",
          "reason": "봇이 아닌 사람이 직접 시스템을 수정하므로 human_only."
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "이용자 개인정보는 들어가지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 이용자 개인정보가 입력에 포함되지 않는다고 직접 말한다."
        },
        "unreleased_data": {
          "value": "yes",
          "quote": "입력은 아직 출시하지 않은 아이템의 데이터 시트라서 미출시 콘텐츠 정보가 들어가고",
          "source": "description",
          "verified": true
        },
        "customer_facing": {
          "value": "no",
          "quote": "목록은 QA 담당자만 보고 이용자에게는 나가지 않으며",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 목록이 QA 담당자만 보고 이용자에게 나가지 않는다고 직접 말한다."
        },
        "human_review": {
          "value": "yes",
          "quote": "담당자가 목록을 확인한 뒤 아이템 관리 도구에서 직접 고친다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "담당자가 목록을 확인한 뒤 직접 수정한다고 명시해 사람 검토를 뒷받침한다."
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇은 오류 후보 목록만 만들고, 담당자가 목록을 확인한 뒤 아이템 관리 도구에서 직접 고친다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "봇은 목록만 생성하고 담당자가 직접 수정한다고 명시해 봇의 직접 쓰기가 없음을 뒷받침한다."
        },
        "decides_about_people": {
          "value": "no",
          "quote": "아이템 데이터만 다루므로 특정 사람에 대한 결정은 하지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 아이템 데이터만 다루므로 특정 사람에 대한 결정이 없다고 직접 말한다."
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 6414,
        "outputTokens": 1459,
        "latencyMs": 10488,
        "cached": true,
        "verify": {
          "checked": 5,
          "rejected": 0,
          "inputTokens": 2081,
          "outputTokens": 407,
          "latencyMs": 3864
        }
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4187,
        "outputTokens": 323,
        "latencyMs": 3462,
        "cached": true
      }
    },
    "documents": {
      "summary": "신규 아이템 데이터 검수(콘텐츠 QA) 건은 미공개 사내 정보(미출시 아이템 데이터)를 다루는 Tier 2 등급으로 판정은 조건부 승격입니다. 핵심 이유는 미출시 아이템 데이터 시트가 미공개 사내 정보에 해당하기 때문이며, 월 순절감액 2,901,610원·월 AI 비용 8,390원·회수 기간 0.2개월로 경제성은 양호합니다. 승격 조건은 대체 담당자 지정 및 월 비용 상한과 비용 부담 부서 지정이며, 대장 신규 등록(new)이 필요합니다.",
      "requests": [],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2876,
        "outputTokens": 288,
        "latencyMs": 2819,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T06:43:17.341Z"
  },
  "case-07": {
    "extract": {
      "summary": "주 1회 경쟁 아바타 서비스의 공지·스토어 업데이트를 수집·정리해 운영 회의용 요약본을 만드는 업무 자동화",
      "steps": [
        {
          "name": "조사 대상 확인",
          "detail": "담당자가 조사할 경쟁 서비스 목록과 확인할 페이지를 지정한다",
          "mode": "human_only",
          "reason": "조사 범위 설정은 사람이 직접 판단하는 단계다"
        },
        {
          "name": "공개 페이지 수집",
          "detail": "봇이 각 경쟁 서비스의 공지·스토어 업데이트 페이지를 탐색·수집한다",
          "mode": "auto",
          "reason": "공개 웹 페이지 수집은 규칙적 처리이며 오류 시 재수집 가능하다"
        },
        {
          "name": "요약본 초안 작성",
          "detail": "봇이 수집 내용을 한 장 분량의 운영 회의용 요약본으로 정리한다",
          "mode": "human_review",
          "reason": "봇이 초안을 만들고 담당자가 원문 링크와 대조해 확인한 뒤 사용한다"
        },
        {
          "name": "담당자 검토·수정",
          "detail": "담당자가 원문 링크와 대조하여 요약본을 확인하고 필요 시 수정한다",
          "mode": "human_only",
          "reason": "사람이 결과물을 직접 검토하고 고치는 단계다"
        },
        {
          "name": "회의 자료 활용",
          "detail": "완성된 요약본을 사내 운영 회의에서 참고 자료로 사용한다",
          "mode": "human_only",
          "reason": "회의 활용은 사람이 직접 수행하며 봇이 개입하지 않는다"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "입력은 누구나 볼 수 있는 공개 웹 페이지뿐이고 사내 미공개 자료나 이용자 개인정보는 넣지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 이용자 개인정보를 입력으로 넣지 않는다고 직접 명시한다."
        },
        "unreleased_data": {
          "value": "no",
          "quote": "입력은 누구나 볼 수 있는 공개 웹 페이지뿐이고 사내 미공개 자료나 이용자 개인정보는 넣지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 사내 미공개 자료를 넣지 않는다고 직접 명시한다."
        },
        "customer_facing": {
          "value": "no",
          "quote": "정리본은 담당자가 원문 링크와 대조해 확인한 뒤 사내 회의에서만 쓰고 이용자에게는 나가지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 산출물이 사내 회의에서만 쓰이고 이용자에게 나가지 않는다고 직접 말한다."
        },
        "human_review": {
          "value": "yes",
          "quote": "정리본은 담당자가 원문 링크와 대조해 확인한 뒤 사내 회의에서만 쓰고 이용자에게는 나가지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문에서 담당자가 원문과 대조 확인한다고 직접 명시한다."
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇이 다른 시스템에 쓰거나 발송하는 일은 없고 특정 사람에 대한 결정도 하지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 봇이 다른 시스템에 쓰거나 발송하는 일이 없다고 직접 말한다."
        },
        "decides_about_people": {
          "value": "no",
          "quote": "봇이 다른 시스템에 쓰거나 발송하는 일은 없고 특정 사람에 대한 결정도 하지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 특정 사람에 대한 결정도 하지 않는다고 직접 명시한다."
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 6603,
        "outputTokens": 1673,
        "latencyMs": 10922,
        "cached": true,
        "verify": {
          "checked": 6,
          "rejected": 0,
          "inputTokens": 2311,
          "outputTokens": 441,
          "latencyMs": 3250
        }
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4159,
        "outputTokens": 50,
        "latencyMs": 1364,
        "cached": true
      }
    },
    "documents": {
      "summary": "운영기획팀의 '경쟁 서비스 업데이트 조사' 자동화 신청은 반려(reject) 판정을 받았습니다. 보안 등급은 Tier 1로, 등급을 높이는 위험 요인은 없으나 월 순절감액이 -10,242원으로 비용 대비 효익이 확인되지 않습니다. 승격을 위해서는 월 비용 상한과 비용 부담 부서 지정이 필요합니다.",
      "requests": [],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2874,
        "outputTokens": 207,
        "latencyMs": 2440,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T06:43:32.072Z"
  },
  "case-08": {
    "extract": {
      "summary": "개발팀의 변경 사항 목록을 받아 정해진 양식에 맞는 업데이트 공지 초안을 자동 작성한다.",
      "steps": [
        {
          "name": "변경 사항 입력",
          "detail": "공지 담당자가 개발팀에서 받은 변경 사항 목록을 AI 포털에 입력한다.",
          "mode": "human_only",
          "reason": "사람이 자료를 직접 붙여 넣는 단계이며 AI가 하는 일이 없다."
        },
        {
          "name": "초안 생성",
          "detail": "AI가 변경 사항 목록을 받아 정해진 공지 양식에 맞는 초안을 작성한다.",
          "mode": "human_review",
          "reason": "AI가 초안을 만들지만 사람이 검토·수정 후에야 사용되는 단계다."
        },
        {
          "name": "초안 검토·수정",
          "detail": "공지 담당자가 AI 초안을 읽고 필요한 부분을 고친다.",
          "mode": "human_only",
          "reason": "사람이 직접 결과를 확인하고 편집하는 단계다."
        },
        {
          "name": "공지 게시",
          "detail": "담당자가 최종 공지를 공지 관리 도구에 직접 올린다.",
          "mode": "human_only",
          "reason": "봇이 직접 게시하지 않고 사람이 시스템에 등록한다."
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "변경 사항 목록에는 아직 공개하지 않은 업데이트 내용이 들어 있고, 이용자 개인정보는 없다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 이용자 개인정보는 없다고 직접 명시하므로 답(no)을 뒷받침함."
        },
        "unreleased_data": {
          "value": "yes",
          "quote": "변경 사항 목록에는 아직 공개하지 않은 업데이트 내용이 들어 있고",
          "source": "description",
          "verified": true
        },
        "customer_facing": {
          "value": "yes",
          "quote": "올린 공지는 이용자에게 그대로 보인다.",
          "source": "description",
          "verified": true
        },
        "human_review": {
          "value": "yes",
          "quote": "초안은 공지 담당자가 읽고 고친 뒤 공지 관리 도구에 직접 올리며",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "담당자가 읽고 고친 뒤 올린다고 하여 사람의 검토 절차를 직접 말함."
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇이 공지를 직접 게시하지는 않고",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "봇이 공지를 직접 게시하지 않는다고 명시하여 답(no)을 직접 뒷받침함."
        },
        "decides_about_people": {
          "value": "no",
          "quote": "특정 사람에 대한 결정도 하지 않는다.",
          "source": "description",
          "verified": true,
          "supported": true,
          "supportReason": "인용문이 특정 사람에 대한 결정을 하지 않는다고 직접 명시함."
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 6197,
        "outputTokens": 1255,
        "latencyMs": 9027,
        "cached": true,
        "verify": {
          "checked": 4,
          "rejected": 0,
          "inputTokens": 1932,
          "outputTokens": 313,
          "latencyMs": 2717
        }
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4057,
        "outputTokens": 50,
        "latencyMs": 1429,
        "cached": true
      }
    },
    "documents": {
      "summary": "업데이트 공지 초안 작성 건은 미공개 사내 정보를 다루고 산출물이 이용자에게 직접 노출되는 점을 고려하여 Tier 2 보안 등급으로 판정되었으며, 판정 결과는 \"파일럿 한정(pilot)\"입니다. 승격을 위해서는 월 비용 상한 및 비용 부담 부서 지정이 필요합니다. 월 AI 비용은 1,939원, 월 순절감액은 778,061원으로 산정되었습니다.",
      "requests": [
        {
          "departmentId": "cs_policy",
          "name": "CS정책팀",
          "message": "「업데이트 공지 초안 작성」건(신청 팀: 서비스운영팀)의 산출물이 이용자에게 직접 노출되어 CS정책팀의 확인이 필요합니다. 이용자 대상 문구 기준(확정할 수 없는 약속 금지 등)에 대한 검토를 요청드립니다. 또한 AI가 생성한 초안이 공지 담당자의 검토·수정을 거쳐 공지 관리 도구에 게시되는 구조이므로, 발송 전 검토 책임자가 누구인지 확인하여 주시기 바랍니다. 검토 결과에 따라 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 여부를 AX 추진팀 심사 담당에게 회신하여 주시기 바랍니다.",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2839,
        "outputTokens": 527,
        "latencyMs": 4412,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T06:43:46.945Z"
  }
};
