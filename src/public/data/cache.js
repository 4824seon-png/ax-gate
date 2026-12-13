// 생성 파일: scripts/build-cache.mjs가 만든다. 직접 고치지 않는다.
// 시드 건의 사전 계산 결과. 실시간 호출이 실패하면 화면이 이 값을 쓰고 "사전 계산 결과"라고 표시한다.
export const CACHE = {
  "case-01": {
    "extract": {
      "summary": "일본 이용자 문의를 번역·분류하고 일본어 답변 초안을 작성해 CS 담당자의 검토 후 발송을 돕는 봇",
      "steps": [
        {
          "name": "문의 입력",
          "detail": "담당자가 일본어 문의 원문을 스크립트에 붙여 넣는다",
          "mode": "human_only",
          "reason": "사람이 직접 문의 텍스트를 복사·입력하는 단계"
        },
        {
          "name": "한국어 번역",
          "detail": "봇이 일본어 문의를 한국어로 번역한다",
          "mode": "auto",
          "reason": "정해진 순서대로 봇이 처리하며 다음 단계로 자동 넘어간다"
        },
        {
          "name": "유형 분류",
          "detail": "봇이 문의를 결제·계정·아이템 등 6개 유형 중 하나로 분류한다",
          "mode": "auto",
          "reason": "고정된 분류 규칙에 따라 봇이 자동 처리한다"
        },
        {
          "name": "초안 작성",
          "detail": "봇이 유형별 템플릿과 용어집을 적용해 일본어 답변 초안을 생성한다",
          "mode": "human_review",
          "reason": "봇이 초안을 만들지만 담당자 확인 후에야 발송에 쓰인다"
        },
        {
          "name": "초안 검토",
          "detail": "담당자가 초안과 확인 필요 사항을 읽고 내용을 수정·확정한다",
          "mode": "human_only",
          "reason": "사람이 직접 검토하고 고치는 단계이며 AI가 개입하지 않는다"
        },
        {
          "name": "답변 발송",
          "detail": "담당자가 문의 관리 도구에서 직접 답변을 이용자에게 발송한다",
          "mode": "human_only",
          "reason": "봇이 발송하지 않고 담당자가 시스템에서 직접 수행한다"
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
          "quote": "答変 초안을 담당자가 확인한 뒤 발송한다.",
          "source": "description",
          "verified": false
        },
        "human_review": {
          "value": "yes",
          "quote": "답변 초안을 담당자가 확인한 뒤 발송한다.",
          "source": "description",
          "verified": true
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇은 초안만 만들고 발송은 담당자가 문의 관리 도구에서 직접 하며",
          "source": "description",
          "verified": true
        },
        "decides_about_people": {
          "value": "no",
          "quote": "환불이나 계정 제재 같은 결정은 봇이 하지 않는다.",
          "source": "description",
          "verified": true
        },
        "fixed_path": {
          "value": "yes",
          "quote": "처리 순서는 번역, 유형 분류, 답변 템플릿 선택, 일본어 초안 작성, 용어 확인으로 매번 같다.",
          "source": "description",
          "verified": true
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 5208,
        "outputTokens": 1183,
        "latencyMs": 8864,
        "cached": true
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
          "reason": "양쪽 모두 일본어 이용자 문의를 한국어로 번역하고 문의 유형을 분류하는 단계가 동일하다."
        }
      ],
      "recommendation": "merge",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4142,
        "outputTokens": 170,
        "latencyMs": 2212,
        "cached": true
      }
    },
    "documents": {
      "summary": "판정은 조건부 승격(conditional)입니다. 개인 API 키로 운영 중 개인정보(이메일 1건)가 탐지되어 Tier 3 등급이 부여되었으며, 기업용 계정으로의 전환과 개인정보 가리기 적용이 가장 중요한 선결 조건입니다. 기업용 계정 전환 전까지 사용을 중지하고, 기존 개인 키는 즉시 폐기하여야 합니다.",
      "pilot": {
        "goal": "기업용 계정 전환 및 개인정보 가리기 적용 후 팀 범위에서 번역·분류·초안 작성 품질과 보안 요건 충족 여부를 확인합니다.",
        "scope": "CS운영팀 6명을 대상으로 일본 이용자 문의 답변 초안 작성 업무 전 단계(번역·분류·초안 작성·검토)에 적용하며, 입력 데이터는 개인정보 가리기를 적용한 문의 본문으로 한정합니다.",
        "weeks": 4,
        "metrics": [
          "개인정보 가리기 적용률 (목표: 100%)",
          "초안 검토 후 수정 없이 발송된 비율",
          "월 AI 비용 실적 (상한 대비)",
          "문의 처리 건수 대비 오류 발생 건수"
        ],
        "stopConditions": [
          "개인정보 미가리기 입력이 1건이라도 발생한 경우",
          "기업용 계정 외 개인 API 키 사용이 확인된 경우",
          "월 AI 비용이 사전 승인된 상한을 초과한 경우",
          "보안 감사에서 Tier 3 위반 사항이 추가 발견된 경우"
        ]
      },
      "mergeProposal": "안녕하세요, 현지화팀 N 님. AX 추진팀 심사 담당입니다. 이번에 CS운영팀 A 님이 신청한 '일본어 문의 답변 초안 봇'을 심사하는 과정에서, 귀 팀의 'reg-02 일본어 문의 번역 봇'과 한국어 번역 및 유형 분류 단계가 중복됨을 확인하였습니다. 중복 단계를 현지화팀 봇으로 일원화하고 CS운영팀 봇은 답변 초안 작성 단계에 집중하는 방식의 통합을 제안드리오니, 양 팀 간 협의 후 통합 방안을 AX 추진팀으로 회신해 주시기 바랍니다.",
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3434,
        "outputTokens": 873,
        "latencyMs": 8631,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T02:55:27.796Z"
  },
  "case-02": {
    "extract": {
      "summary": "신고된 채팅을 유형·제재 수위로 1차 분류하여 운영자 검토용 초안을 제공하는 봇",
      "steps": [
        {
          "name": "채팅 입력",
          "detail": "운영자가 신고 화면에서 채팅 본문과 계정 ID를 복사해 봇에 붙여 넣는다",
          "mode": "human_only",
          "reason": "사람이 직접 자료를 붙여 넣는 행위이므로 human_only"
        },
        {
          "name": "유형 분류",
          "detail": "욕설·스토킹·광고·사칭 등 5개 유형 중 하나로 AI가 분류한다",
          "mode": "human_review",
          "reason": "AI 분류 결과를 운영자가 확인 후 최종 판단하므로 human_review"
        },
        {
          "name": "근거 문장 표시",
          "detail": "판단 근거가 된 채팅 문장을 그대로 추출해 표시한다",
          "mode": "human_review",
          "reason": "AI가 추출한 근거를 운영자가 검토하는 과정의 일부이므로 human_review"
        },
        {
          "name": "제재 수위 제안",
          "detail": "운영 정책표에 따라 주의~운영자 정밀 검토 중 수위를 제안한다",
          "mode": "human_review",
          "reason": "제안만 하고 최종 결정은 운영자가 내리므로 human_review"
        },
        {
          "name": "운영자 최종 결정",
          "detail": "운영자가 AI 제안을 검토하고 제재 여부와 수위를 최종 결정한다",
          "mode": "human_only",
          "reason": "최종 결정은 사람이 직접 내리는 단계이므로 human_only"
        },
        {
          "name": "제재 직접 적용",
          "detail": "운영자가 운영 도구에서 직접 제재를 적용한다",
          "mode": "human_only",
          "reason": "봇은 운영 도구에 연결되어 있지 않아 사람이 직접 실행"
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
          "verified": true
        },
        "customer_facing": {
          "value": "no",
          "quote": "분류 결과는 운영자만 보는 내부 검토 자료라서 이용자에게는 보이지 않는다",
          "source": "description",
          "verified": true
        },
        "human_review": {
          "value": "yes",
          "quote": "봇은 유형과 제재 수위를 제안만 하고 최종 결정은 운영자가 한다",
          "source": "description",
          "verified": true
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "제재 적용은 운영자가 운영 도구에서 직접 하며 봇은 운영 도구에 연결되어 있지 않다",
          "source": "description",
          "verified": true
        },
        "decides_about_people": {
          "value": "no",
          "quote": "봇은 유형과 제재 수위를 제안만 하고 최종 결정은 운영자가 한다",
          "source": "description",
          "verified": true
        },
        "fixed_path": {
          "value": "yes",
          "quote": "처리 순서는 유형 분류, 근거 문장 표시, 수위 제안으로 매번 같다",
          "source": "description",
          "verified": true
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 5159,
        "outputTokens": 1206,
        "latencyMs": 7728,
        "cached": true
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4147,
        "outputTokens": 50,
        "latencyMs": 1462,
        "cached": true
      }
    },
    "documents": {
      "summary": "신고 채팅 1차 분류 봇은 개인정보(채팅 본문·계정 ID)를 입력으로 다루어 Tier 2 보안 등급이 부여되었으며, 판정은 파일럿 한정입니다. 팀 승격을 위해서는 입력 전 개인정보 가리기 적용, 개인정보 처리위탁·국외이전 해당 여부 확인, 월 비용 상한 및 비용 부담 부서 지정이 필요합니다.",
      "pilot": {
        "goal": "모더레이션 담당 4명이 팀 계정으로 봇을 사용하면서 개인정보 가리기 적용 가능성과 분류 품질을 실사용 환경에서 검증합니다.",
        "scope": "커뮤니티운영팀 모더레이션 담당 4명, 신고 채팅 1차 분류 업무에 한정하며, 채팅 본문 및 계정 ID를 입력 데이터로 다룹니다.",
        "weeks": 4,
        "metrics": [
          "운영자 검토 후 AI 분류 일치율(%)",
          "월 처리 건수 대비 분류 오류 건수",
          "개인정보 가리기 적용 준수율(%)",
          "파일럿 기간 중 월 AI 비용(원)"
        ],
        "stopConditions": [
          "개인정보 미가리기 입력이 반복적으로 발생하는 경우",
          "AI 분류 결과 오류율이 허용 기준을 초과하는 경우",
          "개인정보 처리위탁·국외이전 위반 가능성이 확인된 경우",
          "월 비용 상한이 미확정 상태로 2주 이상 지속되는 경우"
        ]
      },
      "mergeProposal": null,
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2948,
        "outputTokens": 602,
        "latencyMs": 5591,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T02:55:42.582Z"
  },
  "case-03": {
    "extract": {
      "summary": "앱·플레이 스토어 공개 리뷰를 주 1회 태깅·요약해 사내 주간 회의 자료로 제공하는 봇",
      "steps": [
        {
          "name": "리뷰 수집",
          "detail": "앱·플레이 스토어 공개 리뷰를 주 1회 내려받고 작성자 닉네임은 제거한다",
          "mode": "human_only",
          "reason": "리뷰 다운로드 및 닉네임 제거는 사람이 직접 수행하는 준비 단계"
        },
        {
          "name": "주제·감정 태깅",
          "detail": "리뷰 한 건씩 주제 6종·감정 3종으로 태그한다",
          "mode": "auto",
          "reason": "정해진 분류 체계에 따른 자동 처리로 오류 시 되돌리기 용이"
        },
        {
          "name": "한 줄 요약 생성",
          "detail": "각 리뷰의 요지를 한국어 한 문장으로 요약한다",
          "mode": "auto",
          "reason": "봇이 초안을 생성하며 이후 사람 검토 단계가 별도 존재"
        },
        {
          "name": "주간 요약 작성",
          "detail": "태깅·요약된 리뷰를 모아 주간 회의용 요약 자료를 만든다",
          "mode": "human_review",
          "reason": "담당자가 원문 리뷰와 대조 확인한 뒤에야 자료로 사용됨"
        },
        {
          "name": "검토 및 확정",
          "detail": "담당자가 요약과 원문 리뷰를 대조 확인하고 최종 자료를 확정한다",
          "mode": "human_only",
          "reason": "사람이 직접 검토·승인하는 단계로 AI가 관여하지 않음"
        },
        {
          "name": "회의 자료 공유",
          "detail": "확정된 요약 자료를 사내 주간 회의에서 공유한다",
          "mode": "human_only",
          "reason": "발송·공유는 사람이 직접 수행하며 봇이 개입하지 않음"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "입력은 누구나 볼 수 있는 공개 리뷰 본문뿐이고 작성자 닉네임은 내려받을 때 빼며",
          "source": "description",
          "verified": true
        },
        "unreleased_data": {
          "value": "no",
          "quote": "미공개 사내 자료는 넣지 않는다",
          "source": "description",
          "verified": true
        },
        "customer_facing": {
          "value": "no",
          "quote": "요약은 사내 주간 회의 자료로만 쓰고 이용자에게는 나가지 않는다",
          "source": "description",
          "verified": true
        },
        "human_review": {
          "value": "yes",
          "quote": "회의 전에 담당자가 요약을 읽고 원문 리뷰와 맞는지 확인한 뒤 공유한다",
          "source": "description",
          "verified": true
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇은 요약 글만 만들 뿐 다른 시스템에 쓰거나 리뷰에 답글을 다는 일은 하지 않고",
          "source": "description",
          "verified": true
        },
        "decides_about_people": {
          "value": "no",
          "quote": "특정 이용자에 대한 판단이나 조치도 하지 않는다",
          "source": "description",
          "verified": true
        },
        "fixed_path": {
          "value": "yes",
          "quote": "처리 순서는 매주 같고 급하지 않아서 주말에 모아 한꺼번에 돌려도 된다",
          "source": "description",
          "verified": true
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 5271,
        "outputTokens": 1227,
        "latencyMs": 8745,
        "cached": true
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4243,
        "outputTokens": 50,
        "latencyMs": 1361,
        "cached": true
      }
    },
    "documents": {
      "summary": "판정은 팀 승격(promote)으로, 공개 리뷰만 처리하고 담당자 검토 후 사내 공유에 그치는 저위험 업무(Tier 1)입니다. 기업용 Claude 계정을 그대로 사용하므로 보안 요건을 충족합니다. 승격 전 월 비용 상한과 비용 부담 부서를 지정해야 합니다.",
      "pilot": {
        "goal": "팀 3명이 공유 사용 시 주간 요약의 품질과 비용이 조건 범위 안에서 유지되는지 확인합니다.",
        "scope": "운영기획팀 3명(소유자 D, 대체 담당자 E 포함)이 앱·플레이 스토어 공개 리뷰를 대상으로 주간 태깅·요약 업무 전 단계를 수행하며, 작성자 닉네임이 제거된 리뷰 본문만 입력 데이터로 사용합니다.",
        "weeks": 4,
        "metrics": [
          "주간 요약 정확도: 담당자 검토 시 원문 불일치 건수",
          "월 AI 비용(목표: 4,975원 수준 유지)",
          "팀원별 주간 처리 건수 및 완료율",
          "요약 자료 회의 활용률(회의 횟수 대비 자료 제출 횟수)"
        ],
        "stopConditions": [
          "월 AI 비용이 사전 지정 상한을 초과할 경우",
          "원문 불일치율이 10%를 넘는 주가 2회 이상 발생할 경우",
          "미공개 사내 자료가 봇 입력에 포함되는 사례가 확인될 경우",
          "기업용 계정 외 계정으로 봇이 실행되는 사례가 확인될 경우"
        ]
      },
      "mergeProposal": null,
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3036,
        "outputTokens": 632,
        "latencyMs": 6521,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T02:55:59.213Z"
  },
  "case-04": {
    "extract": {
      "summary": "한국어 공지 원문과 번역문을 대조해 오역·누락·용어 불일치를 찾아 검수 의견을 제공하는 봇",
      "steps": [
        {
          "name": "원문·번역 입력",
          "detail": "공지 담당자가 한국어 원문과 번역문을 봇에 붙여 넣는다",
          "mode": "human_only",
          "reason": "자료를 봇에 입력하는 행위는 사람이 직접 수행하는 단계"
        },
        {
          "name": "번역 대조",
          "detail": "봇이 한국어 원문과 일본어·영어 번역문을 비교해 오역·누락을 탐지한다",
          "mode": "human_review",
          "reason": "봇이 초안(검수 의견)을 생성하며, 사람이 확인 후 사용하는 단계"
        },
        {
          "name": "용어집 확인",
          "detail": "봇이 번역문의 서비스 용어를 용어집 표기와 대조해 불일치를 찾는다",
          "mode": "human_review",
          "reason": "봇이 검수 의견 초안을 생성하며, 사람 확인 전에 쓰이지 않는 단계"
        },
        {
          "name": "검수 의견 정리",
          "detail": "봇이 대조·용어 확인 결과를 취합해 최종 검수 의견서를 작성한다",
          "mode": "human_review",
          "reason": "봇이 의견서를 생성하고 담당자가 읽은 뒤 번역문을 직접 수정함"
        },
        {
          "name": "번역문 수정",
          "detail": "공지 담당자가 검수 의견을 보고 번역문을 직접 고친다",
          "mode": "human_only",
          "reason": "최종 수정은 사람이 직접 수행하며 봇이 개입하지 않음"
        },
        {
          "name": "공지 게시",
          "detail": "담당자가 수정된 번역문을 서비스에 직접 게시한다",
          "mode": "human_only",
          "reason": "봇이 시스템에 쓰거나 게시하지 않으며 사람이 최종 발행"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "이용자 개인정보는 없다",
          "source": "description",
          "verified": true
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
          "verified": true
        },
        "human_review": {
          "value": "yes",
          "quote": "검수 의견은 공지 담당자가 읽고 번역문을 직접 고치며",
          "source": "description",
          "verified": true
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇이 공지를 게시하거나 다른 시스템을 고치지는 않는다",
          "source": "description",
          "verified": true
        },
        "decides_about_people": {
          "value": "no",
          "quote": "특정 사람에 대한 결정도 하지 않는다",
          "source": "description",
          "verified": true
        },
        "fixed_path": {
          "value": "yes",
          "quote": "처리 순서는 번역 대조, 용어집 확인, 의견 정리로 매번 같다",
          "source": "description",
          "verified": true
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4470,
        "outputTokens": 1232,
        "latencyMs": 7892,
        "cached": true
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
          "reason": "번역 대조, 용어집 확인, 검수 의견 정리 모두 한국어 원문과 번역문을 대상으로 동일한 작업을 수행한다."
        }
      ],
      "recommendation": "reuse",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4160,
        "outputTokens": 188,
        "latencyMs": 2193,
        "cached": true
      }
    },
    "documents": {
      "summary": "판정은 \"기존 봇으로 통합 (merge)\"입니다. 현지화팀의 번역 검수 봇(reg-01)이 번역 대조·용어집 확인·검수 의견 정리 단계에서 동일한 작업을 수행하는 중복 봇으로 확인되었습니다. 승격을 위해서는 월 비용 상한과 비용 부담 부서를 지정해야 합니다.",
      "pilot": {
        "goal": "현지화팀 번역 검수 봇을 서비스운영팀 공지 검수 업무에 적용했을 때 오역·누락·용어 불일치 탐지 품질이 기존 수동 검수 수준을 충족하는지 확인합니다.",
        "scope": "서비스운영팀 공지 담당자 3명을 대상으로, 월 40건 중 파일럿 기간 내 발생하는 한국어·일본어·영어 공지 검수 업무에 현지화팀 번역 검수 봇을 적용합니다. 미공개 공지 원문(Tier 2)을 다루며 이용자 개인정보는 포함하지 않습니다.",
        "weeks": 4,
        "metrics": [
          "검수 의견 내 오역·누락 탐지 정확도 (담당자 수동 확인 대비 일치율)",
          "용어집 불일치 탐지율 (건수 기준)",
          "건당 검수 소요 시간 (봇 도입 전후 비교)",
          "월 AI 비용 (상한 준수 여부)"
        ],
        "stopConditions": [
          "미공개 공지 내용이 허가되지 않은 채널로 유출되는 경우",
          "오역·누락 탐지 정확도가 수동 검수 대비 70% 미만으로 떨어지는 경우",
          "월 AI 비용이 사전 합의된 상한을 초과하는 경우",
          "현지화팀 봇 운영에 서비스운영팀 업무 추가로 인한 장애가 발생하는 경우"
        ]
      },
      "mergeProposal": "안녕하세요, 현지화팀 K님. AX 추진팀 심사 담당입니다. 서비스운영팀(소유자: F)에서 신청한 다국어 공지 검수 봇을 심사한 결과, 번역 대조·용어집 확인·검수 의견 정리 단계가 귀 팀의 번역 검수 봇(reg-01)과 중복되는 것으로 확인되었습니다. 번역 검수 봇 설명에 타 팀도 요청 시 함께 사용할 수 있다고 명시되어 있어, 서비스운영팀이 기존 봇을 공동 활용하는 방식으로 통합하는 것을 제안드립니다. 비용 부담 부서 및 월 비용 상한 협의를 포함하여 통합 가능 여부를 검토해 주시면 감사하겠습니다.",
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3275,
        "outputTokens": 990,
        "latencyMs": 8960,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T02:56:18.261Z"
  },
  "case-05": {
    "extract": {
      "summary": "모니터링 경보 수신 시 관련 내부 지표·로그를 자동 수집·요약해 당직자에게 제공하는 봇",
      "steps": [
        {
          "name": "경보 수신",
          "detail": "모니터링 시스템에서 경보가 발생하면 봇이 트리거됨",
          "mode": "auto",
          "reason": "경보 감지는 자동화되며 사람 개입 없이 다음 단계로 넘어감"
        },
        {
          "name": "지표·로그 수집",
          "detail": "경보 유형에 따라 관련 내부 지표와 오류 로그를 조회·수집",
          "mode": "auto",
          "reason": "경보 종류별로 조회 대상이 달라지지만 봇이 자동 처리하는 단계"
        },
        {
          "name": "요약 생성",
          "detail": "수집된 지표와 로그를 바탕으로 원인 추정 요약문 초안 작성",
          "mode": "human_review",
          "reason": "AI가 초안을 만들고, 채널 공유 전 당직자 확인 여부가 미정으로 검토 가능성 있음"
        },
        {
          "name": "당직자 확인·공유",
          "detail": "당직자가 요약을 검토하고 당직 채널에 공유할지 결정",
          "mode": "human_only",
          "reason": "최종 공유 여부 결정 및 발송은 사람이 직접 수행"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "이용자 개인정보는 넣지 않는다",
          "source": "description",
          "verified": true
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
          "verified": true
        },
        "human_review": {
          "value": "unknown",
          "quote": "요약을 당직자가 먼저 확인한 뒤 채널에 공유할지, 봇이 바로 당직 채널에 올리게 할지는 아직 정하지 못했다",
          "source": "description",
          "verified": true
        },
        "writes_to_systems": {
          "value": "unknown",
          "quote": "요약을 당직자가 먼저 확인한 뒤 채널에 공유할지, 봇이 바로 당직 채널에 올리게 할지는 아직 정하지 못했다",
          "source": "description",
          "verified": true
        },
        "decides_about_people": {
          "value": "no",
          "quote": "서버 상태만 다루므로 특정 사람에 대한 결정은 하지 않는다",
          "source": "description",
          "verified": true
        },
        "fixed_path": {
          "value": "no",
          "quote": "경보마다 봐야 할 지표와 로그가 달라서 조회 순서가 매번 같지는 않다",
          "source": "description",
          "verified": true
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4488,
        "outputTokens": 1037,
        "latencyMs": 7147,
        "cached": true
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4072,
        "outputTokens": 193,
        "latencyMs": 2650,
        "cached": true
      }
    },
    "documents": {
      "summary": "서비스운영팀의 모니터링 경보 요약 봇 신청은 조건부 승격으로 판정되었습니다. 미공개 내부 지표·오류 로그를 다루며 자동 공유 여부가 미확정인 점이 Tier 3 등급 사유가 되었습니다. 월 비용 상한과 비용 부담 부서를 지정하는 것이 가장 중요한 승격 조건입니다.",
      "pilot": {
        "goal": "당직자 검토 후 채널 공유 방식으로 운영 시 경보 처리 시간 단축 효과와 요약 품질을 확인합니다.",
        "scope": "서비스운영팀 당직자 8명을 대상으로, 모니터링 경보 수신·지표 수집·요약 생성·당직자 확인 단계에 한정하여 미공개 내부 지표와 오류 로그를 다룹니다.",
        "weeks": 4,
        "metrics": [
          "경보 1건당 평균 처리 소요 시간(분)",
          "당직자가 요약 수정 없이 채널 공유한 비율(%)",
          "월 AI 비용(원)",
          "요약 생성 오류 또는 누락 발생 건수"
        ],
        "stopConditions": [
          "미공개 내부 지표가 외부 채널로 유출되는 사고 발생 시",
          "월 AI 비용이 사전 지정 상한을 초과하는 경우",
          "당직자 검토 없이 채널에 자동 공유되는 동작이 확인된 경우",
          "요약 오류로 당직자가 잘못된 판단을 내린 사례가 2건 이상 발생 시"
        ]
      },
      "mergeProposal": null,
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2895,
        "outputTokens": 586,
        "latencyMs": 5712,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T02:56:33.774Z"
  },
  "case-06": {
    "extract": {
      "summary": "신규 아이템 출시 전 이름·설명문·가격·카테고리·일본어 표기 등 등록 규칙 위반 후보를 봇이 먼저 추출해 담당자가 검토하는 QA 보조 자동화",
      "steps": [
        {
          "name": "데이터 시트 입력",
          "detail": "담당자가 미출시 아이템 데이터 시트를 봇에 붙여 넣거나 업로드한다",
          "mode": "human_only",
          "reason": "자료를 봇에 넣는 행위는 사람이 직접 수행하는 단계"
        },
        {
          "name": "규칙 위반 후보 추출",
          "detail": "봇이 체크리스트 순서대로 이름·설명문·가격·카테고리·일본어 표기를 검사해 위반 후보 목록을 생성한다",
          "mode": "human_review",
          "reason": "봇이 초안(후보 목록)을 만들고 담당자가 확인 후 사용하는 단계"
        },
        {
          "name": "목록 검토 및 확정",
          "detail": "QA 담당자가 봇이 만든 오류 후보 목록을 직접 확인하고 실제 오류 여부를 판단한다",
          "mode": "human_only",
          "reason": "봇의 결과를 사람이 읽고 판단하는 단계로 AI가 하지 않는 일"
        },
        {
          "name": "아이템 데이터 수정",
          "detail": "담당자가 아이템 관리 도구에서 직접 오류 항목을 수정한다",
          "mode": "human_only",
          "reason": "시스템에 반영하는 행동을 사람이 직접 수행하는 단계"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "이용자 개인정보는 들어가지 않는다",
          "source": "description",
          "verified": true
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
          "verified": true
        },
        "human_review": {
          "value": "yes",
          "quote": "담당자가 목록을 확인한 뒤 아이템 관리 도구에서 직접 고친다",
          "source": "description",
          "verified": true
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇은 오류 후보 목록만 만들고, 담당자가 목록을 확인한 뒤 아이템 관리 도구에서 직접 고친다",
          "source": "description",
          "verified": true
        },
        "decides_about_people": {
          "value": "no",
          "quote": "아이템 데이터만 다루므로 특정 사람에 대한 결정은 하지 않는다",
          "source": "description",
          "verified": true
        },
        "fixed_path": {
          "value": "yes",
          "quote": "확인 항목과 순서는 체크리스트로 정해져 있어 매번 같고",
          "source": "description",
          "verified": true
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4525,
        "outputTokens": 1133,
        "latencyMs": 7278,
        "cached": true
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4203,
        "outputTokens": 314,
        "latencyMs": 3316,
        "cached": true
      }
    },
    "documents": {
      "summary": "신규 아이템 데이터 검수 봇은 조건부 승격 판정을 받았습니다. 미공개 아이템 데이터를 다루는 Tier 2 보안 등급 업무로, 담당자가 최종 판단·수정을 직접 수행하는 보조 자동화로 위험도는 낮습니다. 대체 담당자 지정 및 월 비용 상한과 비용 부담 부서 지정이 승격 조건입니다.",
      "pilot": {
        "goal": "체크리스트 기반 규칙 위반 후보 추출 정확도와 담당자 검토 효율성을 실운영 조건에서 확인합니다.",
        "scope": "콘텐츠운영팀 QA 담당자 4명을 대상으로, 미출시 아이템 데이터 시트의 이름·설명문·가격·카테고리·일본어 표기 항목에 한해 파일럿을 진행합니다.",
        "weeks": 4,
        "metrics": [
          "봇 위반 후보 목록의 정탐률(실제 오류 중 봇이 적발한 비율)",
          "오탐률(봇이 오류로 표시했으나 실제 정상인 비율)",
          "담당자 1인당 월 평균 검수 소요 시간",
          "월 AI 비용 실측값(상한 준수 여부)"
        ],
        "stopConditions": [
          "오탐률이 30%를 초과하여 담당자 검토 부담이 증가하는 경우",
          "미공개 아이템 데이터가 외부로 유출되거나 접근 권한 외 인원에게 노출되는 경우",
          "월 AI 비용이 사전 지정한 상한을 초과하는 경우",
          "대체 담당자 미지정 상태가 파일럿 종료 시까지 해소되지 않는 경우"
        ]
      },
      "mergeProposal": null,
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2966,
        "outputTokens": 642,
        "latencyMs": 6279,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T02:56:50.651Z"
  },
  "case-07": {
    "extract": {
      "summary": "주 1회 경쟁 아바타 서비스의 공지·스토어 업데이트를 조사해 운영 회의용 한 장 요약본을 자동 작성하는 봇",
      "steps": [
        {
          "name": "대상 서비스 확인",
          "detail": "조사할 경쟁 서비스 서너 곳의 목록을 담당자가 봇에 입력",
          "mode": "human_only",
          "reason": "담당자가 직접 조사 대상을 지정하는 단계로 AI가 하지 않는다"
        },
        {
          "name": "공개 페이지 수집",
          "detail": "서비스별 공지 및 스토어 업데이트 페이지를 자동으로 탐색·수집",
          "mode": "auto",
          "reason": "공개 웹 페이지 접근이며 개인정보·미공개 자료 없이 규칙적 수집"
        },
        {
          "name": "요약본 초안 작성",
          "detail": "수집한 내용을 바탕으로 회의용 한 장 요약본 초안 생성",
          "mode": "human_review",
          "reason": "담당자가 원문 링크와 대조·확인 후 사용하므로 사람 검토 필요"
        },
        {
          "name": "담당자 검토·수정",
          "detail": "담당자가 원문 링크와 대조해 초안을 확인하고 필요 시 수정",
          "mode": "human_only",
          "reason": "사람이 직접 검토하고 고치는 단계로 AI가 관여하지 않는다"
        },
        {
          "name": "사내 회의 활용",
          "detail": "완성된 요약본을 운영 회의에서 내부 참고 자료로 사용",
          "mode": "human_only",
          "reason": "사람이 직접 활용하는 최종 단계이며 이용자에게 나가지 않는다"
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "입력은 누구나 볼 수 있는 공개 웹 페이지뿐이고 사내 미공개 자료나 이용자 개인정보는 넣지 않는다.",
          "source": "description",
          "verified": true
        },
        "unreleased_data": {
          "value": "no",
          "quote": "입력은 누구나 볼 수 있는 공개 웹 페이지뿐이고 사내 미공개 자료나 이용자 개인정보는 넣지 않는다.",
          "source": "description",
          "verified": true
        },
        "customer_facing": {
          "value": "no",
          "quote": "정리본은 담당자가 원문 링크와 대조해 확인한 뒤 사내 회의에서만 쓰고 이용자에게는 나가지 않는다.",
          "source": "description",
          "verified": true
        },
        "human_review": {
          "value": "yes",
          "quote": "정리본은 담당자가 원문 링크와 대조해 확인한 뒤 사내 회의에서만 쓰고 이용자에게는 나가지 않는다.",
          "source": "description",
          "verified": true
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇이 다른 시스템에 쓰거나 발송하는 일은 없고 특정 사람에 대한 결정도 하지 않는다.",
          "source": "description",
          "verified": true
        },
        "decides_about_people": {
          "value": "no",
          "quote": "봇이 다른 시스템에 쓰거나 발송하는 일은 없고 특정 사람에 대한 결정도 하지 않는다.",
          "source": "description",
          "verified": true
        },
        "fixed_path": {
          "value": "no",
          "quote": "서비스마다 공지 위치와 형식이 달라서 어디를 몇 번 찾아봐야 하는지는 매번 다르다.",
          "source": "description",
          "verified": true
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4484,
        "outputTokens": 1310,
        "latencyMs": 7750,
        "cached": true
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4144,
        "outputTokens": 50,
        "latencyMs": 1270,
        "cached": true
      }
    },
    "documents": {
      "summary": "판정은 반려입니다. 월 순절감액이 –10,242원으로 비용 대비 효익이 확인되지 않으며, 월 비용 상한 및 비용 부담 부서가 지정되지 않아 승격 조건을 충족하지 못하였습니다. 재신청 시에는 월 비용 상한과 비용 부담 부서를 명시하여 제출하여야 합니다.",
      "pilot": {
        "goal": "재신청 전 월 비용 상한 및 비용 부담 부서 지정 후 봇의 요약 정확도와 실제 비용이 허용 범위 내에 있는지 확인합니다.",
        "scope": "운영기획팀 담당자 1명, 주 1회 경쟁 아바타 서비스 공지·스토어 업데이트 조사 업무, 공개 웹 페이지 데이터만 사용합니다.",
        "weeks": 4,
        "metrics": [
          "월 AI 실제 비용(원)",
          "요약본 초안 대비 담당자 수정 건수",
          "건당 처리 소요 시간(분)",
          "담당자 검토 통과율(%)"
        ],
        "stopConditions": [
          "월 AI 비용이 사전 지정 상한을 초과하는 경우",
          "요약본 오류로 담당자 수정 건수가 건당 5건을 초과하는 경우",
          "공개 페이지 수집 실패율이 50% 이상인 경우",
          "비용 부담 부서 미지정 상태가 파일럿 종료 시까지 해소되지 않는 경우"
        ]
      },
      "mergeProposal": null,
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2933,
        "outputTokens": 558,
        "latencyMs": 5486,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T02:57:05.163Z"
  },
  "case-08": {
    "extract": {
      "summary": "개발팀의 변경 사항 목록을 받아 정해진 양식에 맞는 업데이트 공지 초안을 자동으로 작성한다.",
      "steps": [
        {
          "name": "변경 사항 입력",
          "detail": "공지 담당자가 개발팀의 변경 사항 목록을 AI 포털에 붙여 넣는다.",
          "mode": "human_only",
          "reason": "사람이 직접 자료를 입력하는 단계이며 AI가 개입하지 않는다."
        },
        {
          "name": "공지 초안 생성",
          "detail": "AI가 변경 사항 목록을 정해진 공지 양식에 맞춰 초안으로 변환한다.",
          "mode": "human_review",
          "reason": "AI가 초안을 만들고 사람이 확인한 뒤에야 사용되는 단계다."
        },
        {
          "name": "초안 검토 및 수정",
          "detail": "공지 담당자가 AI 초안을 읽고 필요한 부분을 직접 고친다.",
          "mode": "human_only",
          "reason": "사람이 AI 결과물을 검토하고 수정하는 단계다."
        },
        {
          "name": "공지 게시",
          "detail": "담당자가 최종 공지를 공지 관리 도구에 직접 올린다.",
          "mode": "human_only",
          "reason": "봇이 직접 게시하지 않고 사람이 시스템에 직접 올린다."
        }
      ],
      "facts": {
        "personal_data": {
          "value": "no",
          "quote": "변경 사항 목록에는 아직 공개하지 않은 업데이트 내용이 들어 있고, 이용자 개인정보는 없다.",
          "source": "description",
          "verified": true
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
          "verified": true
        },
        "writes_to_systems": {
          "value": "no",
          "quote": "봇이 공지를 직접 게시하지는 않고",
          "source": "description",
          "verified": true
        },
        "decides_about_people": {
          "value": "no",
          "quote": "특정 사람에 대한 결정도 하지 않는다.",
          "source": "description",
          "verified": true
        },
        "fixed_path": {
          "value": "yes",
          "quote": "입력은 변경 사항 목록 하나, 출력은 공지 초안 하나이고 중간에 따로 찾아보거나 갈라지는 단계가 없어 매번 같은 경로다.",
          "source": "description",
          "verified": true
        }
      },
      "meta": {
        "step": "extract",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4457,
        "outputTokens": 1051,
        "latencyMs": 6531,
        "cached": true
      }
    },
    "registry": {
      "matches": [],
      "recommendation": "new",
      "meta": {
        "step": "registry",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 4066,
        "outputTokens": 50,
        "latencyMs": 1307,
        "cached": true
      }
    },
    "documents": {
      "summary": "업데이트 공지 초안 작성 봇은 미공개 정보 취급 및 이용자 노출 산출물 생성으로 Tier 2 보안 등급이 적용되어 파일럿 한정 판정을 받았습니다. 월 순절감액 779,354원, 회수 기간 0.2개월로 경제적 효과는 양호하나, 팀 범위 확대 전 월 비용 상한 및 비용 부담 부서 지정이 필요합니다.",
      "pilot": {
        "goal": "정해진 공지 양식 준수율과 담당자 수정 부담 감소를 파일럿 범위 내에서 확인한다.",
        "scope": "서비스운영팀 2명을 대상으로, 개발팀 변경 사항 목록을 입력받아 업데이트 공지 초안을 생성하는 단일 경로 업무에 한정하며, 미공개 업데이트 정보만 처리하고 이용자 개인정보는 취급하지 않는다.",
        "weeks": 4,
        "metrics": [
          "공지 양식 준수율 (초안 대비 양식 항목 충족 비율)",
          "담당자 평균 수정 소요 시간(분/건)",
          "월 처리 건수 대비 봇 처리 완료 비율",
          "월 AI 비용(원)"
        ],
        "stopConditions": [
          "미공개 정보가 외부에 유출되는 사고 발생 시",
          "공지 양식 준수율이 70% 미만으로 2회 연속 측정 시",
          "담당자가 매 건마다 대폭 수정이 필요하다고 판단 시",
          "월 AI 비용이 사전 협의 상한을 초과 시"
        ]
      },
      "mergeProposal": null,
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2840,
        "outputTokens": 602,
        "latencyMs": 5717,
        "cached": true
      }
    },
    "generatedAt": "2026-12-13T02:57:18.721Z"
  }
};
