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
      "summary": "판정은 조건부 승격이며, 개인 API 키 사용 및 샘플 12행에서 이메일 형식의 개인정보가 탐지된 것이 주요 사유입니다. 승격을 위해서는 기업용 계정 전환, 대체 담당자 지정, 입력 전 개인정보 가리기 적용, 월 비용 상한 및 부담 부서 지정, 겹치는 단계의 통합 협의가 필요하며, 기업용 계정 전환 전까지 사용을 중지해야 합니다.",
      "requests": [
        {
          "departmentId": "security",
          "name": "정보보안팀",
          "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 승격 심사 건으로, 프롬프트·스크립트에 키가 적혀 있고 계정 종류가 개인 API 키임이 확인되어 정보보안팀에 확인을 요청드립니다. 프롬프트 2행에서 키 형식이 탐지되었으므로, 해당 키의 즉시 폐기·재발급 및 사용 기록 확인을 부탁드립니다. 또한 기업용 계정 전환 일정과 전환 완료 전까지의 사용 허용 범위를 검토해 주시기 바랍니다. 검토 결과를 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 AX 추진팀 심사 담당에게 회신해 주시기 바랍니다.",
          "drafted": "ai"
        },
        {
          "departmentId": "privacy",
          "name": "개인정보보호 담당(법무팀)",
          "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 승격 심사 건으로, 정규식 검사에서 개인정보가 탐지(샘플 12행에서 이메일 형식 탐지)되었으나 신청서에는 '개인정보 없음'으로 신고되어 있어 개인정보보호 담당(법무팀)에 확인을 요청드립니다. 입력 전 개인정보 가리기 적용 여부를 확인해 주시고, 본 봇의 개인정보 처리위탁 및 국외이전 해당 여부를 검토해 주시기 바랍니다. 아울러 개인 계정·키로 이미 처리된 데이터의 범위와 제공사의 데이터 보관·학습 사용 설정도 확인해 주시기 바랍니다. 검토 결과를 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 AX 추진팀 심사 담당에게 회신해 주시기 바랍니다.",
          "drafted": "ai"
        },
        {
          "departmentId": "cs_policy",
          "name": "CS정책팀",
          "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 승격 심사 건으로, 봇이 생성한 일본어 답변 초안이 담당자 검토 후 이용자에게 발송되는 구조여서 CS정책팀에 확인을 요청드립니다. 이용자 대상 문구 기준(확정할 수 없는 약속 금지 등 CS 정책 준수 여부)을 검토해 주시고, 발송 전 검토 책임자를 확인해 주시기 바랍니다. 검토 결과를 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 AX 추진팀 심사 담당에게 회신해 주시기 바랍니다.",
          "drafted": "ai"
        },
        {
          "departmentId": "owner:reg-02",
          "name": "현지화팀(일본어 문의 번역 봇 소유)",
          "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 승격 심사 건으로, 현지화팀 소유의 '일본어 문의 번역 봇'(reg-02)과 한국어 번역 및 유형 분류 단계가 겹쳐 현지화팀에 협의를 요청드립니다. 심사 결과, 겹치는 단계(한국어 번역·유형 분류)를 기존 봇과 통합하거나 공동 운영하는 방안을 조건부 승격의 협의 조건으로 권고하고 있습니다. 두 봇의 단계를 통합할지 또는 공동 운영할지에 대한 현지화팀의 의견을 부탁드립니다. 협의 결과를 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 AX 추진팀 심사 담당에게 회신해 주시기 바랍니다.",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3977,
        "outputTokens": 1542,
        "latencyMs": 10629,
        "cached": true
      }
    },
    "documentsSignature": "{\"tier\":3,\"verdict\":\"conditional\",\"tierReasons\":[\"개인정보 + 개인 계정: 정규식 검사에서 개인정보 1건(이메일 1건)이 탐지됐습니다. 그런데 계정이 개인 API 키입니다(도구: 개인 API 키로 만든 스크립트).\"],\"conditions\":[\"기업용 계정으로 전환\",\"대체 담당자 지정\",\"입력 전 개인정보 가리기 적용\",\"개인정보 처리위탁·국외이전 해당 여부 확인\",\"겹치는 단계의 통합 협의\",\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[\"프롬프트·스크립트에 적힌 키 즉시 폐기\",\"개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인\",\"개인 키·계정 공유 중단, 회사 관리 키로 재발급\",\"제공사의 데이터 보관·학습 사용 설정 확인\",\"기업용 계정 전환 전까지 사용 중지\"],\"departments\":[[\"security\",[\"프롬프트·스크립트에 키가 적혀 있습니다\",\"계정 종류가 개인 API 키입니다\"],[\"노출된 키의 폐기·재발급과 사용 기록 확인\",\"기업용 계정 전환 일정과 그전까지의 사용 범위\"]],[\"privacy\",[\"정규식 검사에서 개인정보가 탐지됐습니다\",\"신청서에는 \\\"개인정보 없음\\\"으로 신고했습니다\"],[\"입력 전 개인정보 가리기 적용 확인\",\"개인정보 처리위탁·국외이전 해당 여부\",\"개인 계정·키로 이미 보낸 데이터의 범위와 제공사 보관 설정\"]],[\"cs_policy\",[\"산출물이 이용자에게 나갑니다\"],[\"이용자 대상 문구 기준(확정할 수 없는 약속 금지 등)\",\"발송 전 검토 책임자 확인\"]],[\"owner:reg-02\",[\"기존 봇과 단계가 일부 겹칩니다(한국어 번역, 유형 분류)\"],[\"겹치는 단계를 통합하거나 공동 운영할지\"]]],\"note\":\"\"}",
    "documentVariants": [
      {
        "overrides": {
          "form": {
            "backupOwner": "B"
          }
        },
        "signature": "{\"tier\":3,\"verdict\":\"conditional\",\"tierReasons\":[\"개인정보 + 개인 계정: 정규식 검사에서 개인정보 1건(이메일 1건)이 탐지됐습니다. 그런데 계정이 개인 API 키입니다(도구: 개인 API 키로 만든 스크립트).\"],\"conditions\":[\"기업용 계정으로 전환\",\"입력 전 개인정보 가리기 적용\",\"개인정보 처리위탁·국외이전 해당 여부 확인\",\"겹치는 단계의 통합 협의\",\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[\"프롬프트·스크립트에 적힌 키 즉시 폐기\",\"개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인\",\"개인 키·계정 공유 중단, 회사 관리 키로 재발급\",\"제공사의 데이터 보관·학습 사용 설정 확인\",\"기업용 계정 전환 전까지 사용 중지\"],\"departments\":[[\"security\",[\"프롬프트·스크립트에 키가 적혀 있습니다\",\"계정 종류가 개인 API 키입니다\"],[\"노출된 키의 폐기·재발급과 사용 기록 확인\",\"기업용 계정 전환 일정과 그전까지의 사용 범위\"]],[\"privacy\",[\"정규식 검사에서 개인정보가 탐지됐습니다\",\"신청서에는 \\\"개인정보 없음\\\"으로 신고했습니다\"],[\"입력 전 개인정보 가리기 적용 확인\",\"개인정보 처리위탁·국외이전 해당 여부\",\"개인 계정·키로 이미 보낸 데이터의 범위와 제공사 보관 설정\"]],[\"cs_policy\",[\"산출물이 이용자에게 나갑니다\"],[\"이용자 대상 문구 기준(확정할 수 없는 약속 금지 등)\",\"발송 전 검토 책임자 확인\"]],[\"owner:reg-02\",[\"기존 봇과 단계가 일부 겹칩니다(한국어 번역, 유형 분류)\"],[\"겹치는 단계를 통합하거나 공동 운영할지\"]]],\"note\":\"\"}",
        "documents": {
          "summary": "판정은 조건부 승격이며, 주요 사유는 개인 API 키 공유 사용 중 샘플 12행에서 이메일 형식의 개인정보가 탐지된 점입니다. 승격을 위해서는 기업용 계정 전환, 입력 전 개인정보 가리기 적용, 개인정보 처리위탁·국외이전 해당 여부 확인, 겹치는 단계의 통합 협의, 월 비용 상한 및 비용 부담 부서 지정이 필요하며, 기업용 계정 전환 전까지 사용을 중지해야 합니다.",
          "requests": [
            {
              "departmentId": "security",
              "name": "정보보안팀",
              "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 팀 승격 심사 건으로, 프롬프트·스크립트에 키가 적혀 있고 계정 종류가 개인 API 키인 점이 확인되어 정보보안팀에 확인을 요청드립니다. 프롬프트 2행에서 키 형식이 탐지되었으므로, 노출된 키의 즉시 폐기·재발급 및 해당 키의 사용 기록을 확인해 주시기 바랍니다. 기업용 계정 전환 일정과 전환 완료 전까지의 사용 허용 범위도 검토 부탁드립니다. 전환 전까지는 사용 중지가 원칙임을 참고해 주십시오. 검토 결과를 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 형태로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            },
            {
              "departmentId": "privacy",
              "name": "개인정보보호 담당(법무팀)",
              "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 팀 승격 심사 건으로, 신청서에는 개인정보 없음으로 신고되었으나 정규식 검사 샘플 12행에서 이메일 형식이 탐지되어 개인정보보호 담당(법무팀)에 확인을 요청드립니다. 입력 전 개인정보 가리기 적용 여부를 확인해 주시고, 본 봇의 운영이 개인정보 처리위탁 또는 국외이전에 해당하는지 검토해 주시기 바랍니다. 개인 계정·키로 이미 외부 제공사에 전송된 데이터의 범위와 제공사의 데이터 보관·학습 사용 설정도 확인해 주십시오. 검토 결과를 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 형태로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            },
            {
              "departmentId": "cs_policy",
              "name": "CS정책팀",
              "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 팀 승격 심사 건으로, 봇이 생성한 답변 초안이 담당자 검토 후 이용자에게 발송되는 구조여서 CS정책팀에 확인을 요청드립니다. 이용자 대상 문구 기준(확정할 수 없는 약속 금지 등 CS 답변 정책)에 본 봇의 산출물이 부합하는지 검토해 주시기 바랍니다. 또한 발송 전 초안 검토의 책임자가 누구인지 확인해 주십시오. 검토 결과를 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 형태로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            },
            {
              "departmentId": "owner:reg-02",
              "name": "현지화팀(일본어 문의 번역 봇 소유)",
              "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 팀 승격 심사 건으로, 현지화팀이 운영 중인 '일본어 문의 번역 봇'(reg-02)과 한국어 번역 및 유형 분류 단계가 겹쳐 현지화팀에 확인을 요청드립니다. 현재 양쪽 봇 모두 일본어 이용자 문의를 한국어로 번역하고 유형을 분류하는 단계를 수행하고 있어, 겹치는 해당 단계를 통합하거나 공동 운영하는 방안을 협의해 주시기 바랍니다. 심사 결과에도 겹치는 단계의 통합 협의가 승격 조건으로 포함되어 있습니다. 협의 결과를 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 형태로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            }
          ],
          "meta": {
            "step": "documents",
            "model": "au.anthropic.claude-sonnet-4-6",
            "inputTokens": 3961,
            "outputTokens": 1639,
            "latencyMs": 10828,
            "cached": true
          }
        }
      },
      {
        "overrides": {
          "form": {
            "accountType": "enterprise"
          }
        },
        "signature": "{\"tier\":2,\"verdict\":\"conditional\",\"tierReasons\":[\"개인정보: 정규식 검사에서 개인정보 1건(이메일 1건)이 탐지됐습니다.\",\"미공개 정보: 미공개 사내 정보를 다루는지 확인되지 않았습니다(모름은 위험한 쪽으로 계산).\",\"이용자 노출: 산출물이 이용자에게 직접 노출됩니다.\",\"미승인 도구: \\\"개인 API 키로 만든 스크립트\\\"은(는) 승인 도구 목록 2개(Claude 기업용, 사내 AI 포털)에 없습니다.\"],\"conditions\":[\"대체 담당자 지정\",\"입력 전 개인정보 가리기 적용\",\"개인정보 처리위탁·국외이전 해당 여부 확인\",\"겹치는 단계의 통합 협의\",\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[\"프롬프트·스크립트에 적힌 키 즉시 폐기\",\"개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인\",\"개인 키·계정 공유 중단, 회사 관리 키로 재발급\",\"제공사의 데이터 보관·학습 사용 설정 확인\"],\"departments\":[[\"security\",[\"프롬프트·스크립트에 키가 적혀 있습니다\",\"승인 도구 목록에 없는 도구(\\\"개인 API 키로 만든 스크립트\\\")입니다\"],[\"노출된 키의 폐기·재발급과 사용 기록 확인\",\"도구 승인 검토(데이터 보관·학습 사용 설정, 접근 권한)\"]],[\"privacy\",[\"정규식 검사에서 개인정보가 탐지됐습니다\",\"신청서에는 \\\"개인정보 없음\\\"으로 신고했습니다\"],[\"입력 전 개인정보 가리기 적용 확인\",\"개인정보 처리위탁·국외이전 해당 여부\",\"개인 계정·키로 이미 보낸 데이터의 범위와 제공사 보관 설정\"]],[\"cs_policy\",[\"산출물이 이용자에게 나갑니다\"],[\"이용자 대상 문구 기준(확정할 수 없는 약속 금지 등)\",\"발송 전 검토 책임자 확인\"]],[\"owner:reg-02\",[\"기존 봇과 단계가 일부 겹칩니다(한국어 번역, 유형 분류)\"],[\"겹치는 단계를 통합하거나 공동 운영할지\"]]],\"note\":\"\"}",
        "documents": {
          "summary": "일본어 문의 답변 초안 봇(CS운영팀)은 \"조건부 승격\" 판정을 받았습니다. 핵심 사유는 샘플 12행에서 이메일 형식의 개인정보 탐지, 미승인 도구 사용, 대장 등재 봇과의 단계 중복입니다. 대체 담당자 지정, 입력 전 개인정보 가리기 적용, 개인정보 처리위탁·국외이전 해당 여부 확인, 겹치는 단계의 통합 협의, 월 비용 상한 및 비용 부담 부서 지정이 승격 조건입니다.",
          "requests": [
            {
              "departmentId": "security",
              "name": "정보보안팀",
              "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 승격 심사 건으로, 프롬프트·스크립트에 키가 노출되어 있고 미승인 도구('개인 API 키로 만든 스크립트')가 사용되어 정보보안팀 확인이 필요합니다. 프롬프트 2행에서 키 형식이 탐지되었으므로, 해당 키의 즉시 폐기·재발급 및 사용 기록 확인을 요청드립니다. 아울러 사용 도구에 대한 승인 검토(데이터 보관·학습 사용 설정, 접근 권한 포함)도 진행해 주시기 바랍니다. 검토 결과를 승인, 조건부 승인(조건 명시), 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            },
            {
              "departmentId": "privacy",
              "name": "개인정보보호 담당(법무팀)",
              "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 승격 심사 건으로, 신청서에는 개인정보 없음으로 신고되었으나 정규식 검사 결과 샘플 12행에서 이메일 형식이 탐지되어 개인정보보호 담당(법무팀) 확인이 필요합니다. 입력 전 개인정보 가리기 적용 여부, 개인정보 처리위탁·국외이전 해당 여부, 그리고 개인 계정·키로 이미 전송된 데이터의 범위 및 제공사 보관 설정을 확인해 주시기 바랍니다. 검토 결과를 승인, 조건부 승인(조건 명시), 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            },
            {
              "departmentId": "cs_policy",
              "name": "CS정책팀",
              "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 승격 심사 건으로, 봇이 생성한 일본어 답변 초안이 담당자 검토를 거쳐 이용자에게 발송되는 구조여서 CS정책팀 확인이 필요합니다. 이용자 대상 문구 기준(확정할 수 없는 약속 금지 등) 충족 여부와 발송 전 검토 책임자를 확인해 주시기 바랍니다. 검토 결과를 승인, 조건부 승인(조건 명시), 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            },
            {
              "departmentId": "owner:reg-02",
              "name": "현지화팀(일본어 문의 번역 봇 소유)",
              "message": "CS운영팀의 '일본어 문의 답변 초안 봇' 승격 심사 건으로, 현지화팀이 소유한 '일본어 문의 번역 봇'(reg-02)과 한국어 번역 및 유형 분류 단계가 겹쳐 현지화팀 확인이 필요합니다. 양쪽 모두 일본어 이용자 문의를 한국어로 번역하고 유형을 분류하는 단계를 수행하므로, 겹치는 두 단계를 통합하거나 공동 운영하는 방안을 협의해 주시기 바랍니다. 협의 결과를 승인, 조건부 승인(조건 명시), 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            }
          ],
          "meta": {
            "step": "documents",
            "model": "au.anthropic.claude-sonnet-4-6",
            "inputTokens": 4073,
            "outputTokens": 1475,
            "latencyMs": 9410,
            "cached": true
          }
        }
      },
      {
        "overrides": {
          "form": {
            "accountType": "enterprise",
            "backupOwner": "B"
          }
        },
        "signature": "{\"tier\":2,\"verdict\":\"conditional\",\"tierReasons\":[\"개인정보: 정규식 검사에서 개인정보 1건(이메일 1건)이 탐지됐습니다.\",\"미공개 정보: 미공개 사내 정보를 다루는지 확인되지 않았습니다(모름은 위험한 쪽으로 계산).\",\"이용자 노출: 산출물이 이용자에게 직접 노출됩니다.\",\"미승인 도구: \\\"개인 API 키로 만든 스크립트\\\"은(는) 승인 도구 목록 2개(Claude 기업용, 사내 AI 포털)에 없습니다.\"],\"conditions\":[\"입력 전 개인정보 가리기 적용\",\"개인정보 처리위탁·국외이전 해당 여부 확인\",\"겹치는 단계의 통합 협의\",\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[\"프롬프트·스크립트에 적힌 키 즉시 폐기\",\"개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인\",\"개인 키·계정 공유 중단, 회사 관리 키로 재발급\",\"제공사의 데이터 보관·학습 사용 설정 확인\"],\"departments\":[[\"security\",[\"프롬프트·스크립트에 키가 적혀 있습니다\",\"승인 도구 목록에 없는 도구(\\\"개인 API 키로 만든 스크립트\\\")입니다\"],[\"노출된 키의 폐기·재발급과 사용 기록 확인\",\"도구 승인 검토(데이터 보관·학습 사용 설정, 접근 권한)\"]],[\"privacy\",[\"정규식 검사에서 개인정보가 탐지됐습니다\",\"신청서에는 \\\"개인정보 없음\\\"으로 신고했습니다\"],[\"입력 전 개인정보 가리기 적용 확인\",\"개인정보 처리위탁·국외이전 해당 여부\",\"개인 계정·키로 이미 보낸 데이터의 범위와 제공사 보관 설정\"]],[\"cs_policy\",[\"산출물이 이용자에게 나갑니다\"],[\"이용자 대상 문구 기준(확정할 수 없는 약속 금지 등)\",\"발송 전 검토 책임자 확인\"]],[\"owner:reg-02\",[\"기존 봇과 단계가 일부 겹칩니다(한국어 번역, 유형 분류)\"],[\"겹치는 단계를 통합하거나 공동 운영할지\"]]],\"note\":\"\"}",
        "documents": {
          "summary": "일본어 문의 답변 초안 봇(CS운영팀)은 \"조건부 승격\" 판정을 받았습니다. 신청서와 달리 샘플 12행에서 이메일 형식의 개인정보가 탐지되었고, 프롬프트·스크립트에 API 키가 노출된 점, 미승인 도구 사용, 대장 등재 봇과 단계 일부 겹침이 주요 사유입니다. 승격을 위해 입력 전 개인정보 가리기 적용, 개인정보 처리위탁·국외이전 해당 여부 확인, 겹치는 단계의 통합 협의, 월 비용 상한 및 비용 부담 부서 지정이 필요합니다.",
          "requests": [
            {
              "departmentId": "security",
              "name": "정보보안팀",
              "message": "일본어 문의 답변 초안 봇(CS운영팀) 심사 건으로, 프롬프트·스크립트에 키가 노출되어 있고 미승인 도구('개인 API 키로 만든 스크립트')가 사용된 점에 대해 정보보안팀의 확인이 필요합니다. 프롬프트 2행에서 키 형식이 탐지되었으므로, 노출된 키의 즉시 폐기·재발급과 사용 기록 확인을 요청 드립니다. 아울러 해당 도구에 대한 승인 검토(데이터 보관·학습 사용 설정, 접근 권한 포함)를 진행해 주시기 바랍니다. 검토 결과에 따라 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시)로 회신 부탁 드립니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            },
            {
              "departmentId": "privacy",
              "name": "개인정보보호 담당(법무팀)",
              "message": "일본어 문의 답변 초안 봇(CS운영팀) 심사 건으로, 신청서에는 개인정보 없음으로 신고되었으나 정규식 검사에서 샘플 12행에 이메일 형식이 탐지되어 개인정보보호 담당(법무팀)의 확인이 필요합니다. 입력 전 개인정보 가리기 적용 여부, 개인정보 처리위탁·국외이전 해당 여부, 그리고 개인 계정·키로 이미 보낸 데이터의 범위와 제공사 보관 설정을 확인해 주시기 바랍니다. 검토 결과에 따라 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시)로 회신 부탁 드립니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            },
            {
              "departmentId": "cs_policy",
              "name": "CS정책팀",
              "message": "일본어 문의 답변 초안 봇(CS운영팀) 심사 건으로, 봇이 생성한 일본어 답변 초안이 담당자 검토 후 이용자에게 직접 발송되는 구조여서 CS정책팀의 확인이 필요합니다. 이용자 대상 문구 기준(확정할 수 없는 약속 금지 등) 충족 여부와 발송 전 검토 책임자를 확인해 주시기 바랍니다. 검토 결과에 따라 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시)로 회신 부탁 드립니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            },
            {
              "departmentId": "owner:reg-02",
              "name": "현지화팀(일본어 문의 번역 봇 소유)",
              "message": "일본어 문의 답변 초안 봇(CS운영팀) 심사 건으로, 현지화팀이 소유한 '일본어 문의 번역 봇'과 한국어 번역 및 유형 분류 단계가 겹쳐 현지화팀과의 협의가 필요합니다. 중복 운영에 따른 비효율을 방지하기 위해 겹치는 단계(한국어 번역, 유형 분류)를 통합하거나 공동 운영하는 방안을 검토해 주시기 바랍니다. 협의 결과(통합, 공동 운영, 또는 별도 운영 유지)와 그 조건·이유를 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
              "drafted": "ai"
            }
          ],
          "meta": {
            "step": "documents",
            "model": "au.anthropic.claude-sonnet-4-6",
            "inputTokens": 4057,
            "outputTokens": 1461,
            "latencyMs": 9619,
            "cached": true
          }
        }
      }
    ],
    "generatedAt": "2026-12-13T06:41:44.712Z",
    "documentsGeneratedAt": "2026-12-13T07:17:56.122Z"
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
      "summary": "커뮤니티운영팀의 '신고 채팅 1차 분류 봇'은 개인정보를 입력으로 다루고 미공개 사내 정보 취급 여부가 불확실하여 Tier 2로 분류되었으며, 판정은 '파일럿 한정'입니다. 핵심 조건으로 입력 전 개인정보 가리기 적용, 개인정보 처리위탁·국외이전 해당 여부 확인, 월 비용 상한 및 비용 부담 부서 지정이 요구됩니다. 월 순절감액은 1,896,284원, 월 AI 비용은 13,716원이며 대장에는 신규 등록이 권고됩니다.",
      "requests": [
        {
          "departmentId": "privacy",
          "name": "개인정보보호 담당(법무팀)",
          "message": "커뮤니티운영팀의 '신고 채팅 1차 분류 봇' 신청 건과 관련하여, 해당 봇이 개인정보를 입력으로 다루기 때문에 개인정보보호 담당(법무팀)에 확인을 요청드립니다. 운영자가 신고 화면에서 채팅 본문과 계정 ID를 복사하여 봇에 입력하는 구조로, 승격 조건에 따라 입력 전 개인정보 가리기 적용 여부를 확인해 주시기 바랍니다. 아울러 Claude 기업용 도구 사용과 관련하여 개인정보 처리위탁 및 국외이전 해당 여부도 함께 검토 부탁드립니다. 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신해 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3050,
        "outputTokens": 616,
        "latencyMs": 5154,
        "cached": true
      }
    },
    "documentsSignature": "{\"tier\":2,\"verdict\":\"pilot\",\"tierReasons\":[\"개인정보: 개인정보를 입력으로 다룹니다.\",\"미공개 정보: 미공개 사내 정보를 다루는지 확인되지 않았습니다(모름은 위험한 쪽으로 계산).\"],\"conditions\":[\"입력 전 개인정보 가리기 적용\",\"개인정보 처리위탁·국외이전 해당 여부 확인\",\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[],\"departments\":[[\"privacy\",[\"개인정보를 입력으로 다룹니다\"],[\"입력 전 개인정보 가리기 적용 확인\",\"개인정보 처리위탁·국외이전 해당 여부\"]]],\"note\":\"\"}",
    "generatedAt": "2026-12-13T06:42:03.674Z",
    "documentsGeneratedAt": "2026-12-13T07:18:01.279Z"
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
      "summary": "스토어 리뷰 VOC 주간 요약 건은 보안 등급 Tier 1로 '팀 승격' 판정을 받았습니다. 입력 데이터가 공개 리뷰 본문에 한정되고 등급 상향 요인이 없어 낮은 위험도로 평가되었습니다. 승격 조건으로 월 비용 상한 및 비용 부담 부서 지정이 필요합니다.",
      "requests": [],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2990,
        "outputTokens": 193,
        "latencyMs": 2345,
        "cached": true
      }
    },
    "documentsSignature": "{\"tier\":1,\"verdict\":\"promote\",\"tierReasons\":[\"위험 사실 6개 가운데 등급을 올리는 것이 없습니다.\",\"승인 도구 \\\"Claude 기업용\\\"을(를) 기업용 계정으로 사용합니다.\"],\"conditions\":[\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[],\"departments\":[],\"note\":\"\"}",
    "generatedAt": "2026-12-13T06:42:21.045Z",
    "documentsGeneratedAt": "2026-12-13T07:18:03.627Z"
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
      "summary": "판정은 '기존 봇으로 통합'으로, 현지화팀의 번역 검수 봇(reg-01)과 번역 대조·용어집 확인·검수 의견 정리 세 단계가 중복되기 때문입니다. 보안 등급은 미공개 사내 정보를 다루는 Tier 2이며, 월 AI 비용은 1,019원, 월 순절감액은 338,981원, 회수 기간은 1.8개월로 산정되었습니다. 승격 조건으로 월 비용 상한과 비용 부담 부서 지정이 필요합니다.",
      "requests": [
        {
          "departmentId": "owner:reg-01",
          "name": "현지화팀(번역 검수 봇 소유)",
          "message": "서비스운영팀의 '다국어 공지 검수' 신청 건을 검토한 결과, 귀 팀 소유의 번역 검수 봇(reg-01)과 기능이 중복되어 통합 또는 공동 운영 가능 여부를 확인하고자 합니다. 번역 대조·용어집 확인·검수 의견 정리 세 단계가 동일한 작업으로 판단되었으며, 대장 대조 권고에 따라 기존 봇 재사용이 적절한 것으로 심사되었습니다. 서비스운영팀(사용 인원 3명, 월 처리 건수 40건)이 귀 팀 번역 검수 봇을 공동 이용하거나 귀 팀과 공동 운영하는 방안을 검토해 주시기 바랍니다. 또한 승격 조건인 월 비용 상한 및 비용 부담 부서 지정에 대해서도 의견을 함께 주시면 감사하겠습니다. 승인, 조건부 승인(조건 명시), 반려(이유 명시) 중 하나로 회신해 주시기 바랍니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3346,
        "outputTokens": 661,
        "latencyMs": 5844,
        "cached": true
      }
    },
    "documentsSignature": "{\"tier\":2,\"verdict\":\"merge\",\"tierReasons\":[\"미공개 정보: 미공개 사내 정보를 다룹니다.\"],\"conditions\":[\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[],\"departments\":[[\"owner:reg-01\",[\"기존 봇과 기능이 같습니다(번역 대조, 용어집 확인, 검수 의견 정리)\"],[\"기존 봇을 신청 팀이 같이 쓸 수 있는지\"]]],\"note\":\"\"}",
    "generatedAt": "2026-12-13T06:42:39.496Z",
    "documentsGeneratedAt": "2026-12-13T07:18:09.475Z"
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
      "summary": "서비스운영팀의 '서비스 모니터링 경보 요약' 봇은 보안 등급 Tier 3으로 조건부 승격 판정을 받았습니다. 샘플 1·3·5·7행에서 사내 인프라 정보 형식이 탐지되었고, 자동 실행 범위 및 사람 검토 여부가 확인되지 않은 점이 주요 사유입니다. 사내 인프라 정보 제거 또는 마스킹, 월 비용 상한 및 부담 부서 지정, 전사 배포 전 정보보안팀 정식 승인 등 명시된 조건을 충족한 후 승격이 가능합니다.",
      "requests": [
        {
          "departmentId": "security",
          "name": "정보보안팀",
          "message": "서비스운영팀의 '서비스 모니터링 경보 요약' 신청 건을 검토 요청드립니다. 입력 샘플 1·3·5·7행에서 사내 인프라 정보 형식이 탐지되었고, 자동 실행 범위·사람 승인 지점이 불명확하며, 전사 배포를 신청하여 정보보안팀의 확인이 필요합니다. 사내 인프라 정보(호스트·IP·접속 문자열)가 외부 모델로 유출되지 않도록 차단하는 방법, 자동 실행 범위와 사람 승인 지점을 확인해 주시고, 전사 배포에 필요한 접근 권한 및 사용 기록 보관 기간을 포함한 정식 승인 여부를 회신해 주시기 바랍니다. 승인, 조건부 승인(조건 명시), 반려(이유 명시) 중 하나로 회신 부탁드립니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        },
        {
          "departmentId": "platform",
          "name": "플랫폼·인프라팀",
          "message": "서비스운영팀의 '서비스 모니터링 경보 요약' 신청 건을 검토 요청드립니다. 봇이 다른 시스템에 쓰기 작업을 수행하는지 확인되지 않아 플랫폼·인프라팀의 확인이 필요합니다. 연동 계정의 쓰기 권한이 필요한 최소 범위로 제한되어 있는지, 잘못 실행되었을 때 되돌리는 방법이 마련되어 있는지 확인해 주시기 바랍니다. 승인, 조건부 승인(조건 명시), 반려(이유 명시) 중 하나로 회신 부탁드립니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        },
        {
          "departmentId": "finance",
          "name": "재무팀",
          "message": "서비스운영팀의 '서비스 모니터링 경보 요약' 신청 건을 검토 요청드립니다. 전사 범위로 운영될 예정이어서 비용 부담 부서 지정 및 예산 항목 확정이 필요합니다. 월 AI 비용은 9,904원으로 산정되어 있으며, 월 비용 상한과 비용 부담 부서 및 예산 항목을 확인해 주시기 바랍니다. 승인, 조건부 승인(조건 명시), 반려(이유 명시) 중 하나로 회신 부탁드립니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3517,
        "outputTokens": 1148,
        "latencyMs": 7925,
        "cached": true
      }
    },
    "documentsSignature": "{\"tier\":3,\"verdict\":\"conditional\",\"tierReasons\":[\"사람 개입 없는 행동: 다른 시스템에 쓰거나 실행하는지 확인되지 않았습니다(모름은 위험한 쪽으로 계산). 또한 사람이 검토하는지 확인되지 않았습니다(모름은 위험한 쪽으로 계산).\"],\"conditions\":[\"사내 인프라 정보(호스트·IP·접속 문자열)를 입력에서 빼거나 가리기\",\"월 비용 상한과 비용 부담 부서 지정\",\"부서 공용 사용 안내(입력 금지 데이터, 문의 창구) 배포\",\"사용 기록 보관과 월 1회 품질 점검\",\"전사 배포 전 정보보안팀 정식 승인\"],\"retroactive\":[],\"departments\":[[\"security\",[\"입력에 사내 인프라 정보(호스트·IP·접속 문자열)가 들어 있습니다\",\"사람 개입 없는 행동 또는 사람에 대한 결정이 있을 수 있습니다\",\"전사 배포를 신청했습니다\"],[\"사내 인프라 정보가 외부 모델로 나가지 않게 막는 방법 확인\",\"자동 실행 범위와 사람 승인 지점 확인\",\"전사 배포 정식 승인(접근 권한, 사용 기록 보관 기간)\"]],[\"platform\",[\"다른 시스템에 쓰는지 확인되지 않았습니다\"],[\"연동 계정의 쓰기 권한을 필요한 범위로 제한\",\"잘못 실행됐을 때 되돌리는 방법\"]],[\"finance\",[\"전사 범위로 비용 부담 부서를 정해야 합니다\"],[\"월 비용 상한\",\"비용 부담 부서와 예산 항목\"]]],\"note\":\"\"}",
    "generatedAt": "2026-12-13T06:43:00.567Z",
    "documentsGeneratedAt": "2026-12-13T07:18:17.406Z"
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
      "summary": "신규 아이템 데이터 검수(콘텐츠 QA) 건은 조건부 승격으로 판정되었습니다. 미출시 아이템 데이터(이름·설명문·가격·카테고리·일본어 표기)를 다루는 Tier 2 보안 등급 업무로, 이용자 개인정보는 포함되지 않습니다. 승격을 위해 대체 담당자 지정 및 월 비용 상한과 비용 부담 부서 지정이 필요합니다.",
      "requests": [],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2889,
        "outputTokens": 218,
        "latencyMs": 2338,
        "cached": true
      }
    },
    "documentsSignature": "{\"tier\":2,\"verdict\":\"conditional\",\"tierReasons\":[\"미공개 정보: 미공개 사내 정보를 다룹니다.\"],\"conditions\":[\"대체 담당자 지정\",\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[],\"departments\":[],\"note\":\"\"}",
    "generatedAt": "2026-12-13T06:43:17.341Z",
    "documentsGeneratedAt": "2026-12-13T07:18:19.745Z"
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
      "summary": "경쟁 서비스 업데이트 조사 자동화 건(운영기획팀)은 반려 판정입니다. 월 순절감액이 -10,242원으로 0 이하인 것이 판정 이유입니다. 재신청 시에는 월 비용 상한과 비용 부담 부서 지정이 필요합니다.",
      "requests": [],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 3081,
        "outputTokens": 161,
        "latencyMs": 2388,
        "cached": true
      }
    },
    "documentsSignature": "{\"tier\":1,\"verdict\":\"reject\",\"tierReasons\":[\"위험 사실 6개 가운데 등급을 올리는 것이 없습니다.\",\"승인 도구 \\\"Claude 기업용\\\"을(를) 기업용 계정으로 사용합니다.\"],\"conditions\":[\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[],\"departments\":[],\"note\":\"\"}",
    "generatedAt": "2026-12-13T06:43:32.072Z",
    "documentsGeneratedAt": "2026-12-13T07:19:03.182Z"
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
      "summary": "업데이트 공지 초안 작성 건은 미공개 사내 정보를 다루고 산출물이 이용자에게 직접 노출되어 보안 등급 Tier 2로 판정되었으며, 판정은 \"파일럿 한정\"입니다. 봇이 공지를 직접 게시하지 않고 담당자의 검토·수정 후 게시되는 구조입니다. 승격을 위해서는 월 비용 상한과 비용 부담 부서 지정이 필요합니다.",
      "requests": [
        {
          "departmentId": "cs_policy",
          "name": "CS정책팀",
          "message": "서비스운영팀의 '업데이트 공지 초안 작성' 신청 건과 관련하여, 산출물이 이용자에게 직접 노출되는 구조이므로 CS정책팀의 확인을 요청드립니다. 이용자 대상 문구 기준(확정할 수 없는 약속 금지 등 포함)에 본 건의 공지 초안이 부합하는지 검토 부탁드립니다. 또한 공지 담당자가 초안을 검토·수정한 후 게시하는 단계에서의 발송 전 검토 책임자를 확인하여 주시기 바랍니다. 승인, 조건부 승인(조건 명시), 또는 반려(이유 명시) 중 하나로 회신하여 주시면 감사하겠습니다. — AX 추진팀 심사 담당",
          "drafted": "ai"
        }
      ],
      "meta": {
        "step": "documents",
        "model": "au.anthropic.claude-sonnet-4-6",
        "inputTokens": 2852,
        "outputTokens": 513,
        "latencyMs": 4663,
        "cached": true
      }
    },
    "documentsSignature": "{\"tier\":2,\"verdict\":\"pilot\",\"tierReasons\":[\"미공개 정보: 미공개 사내 정보를 다룹니다.\",\"이용자 노출: 산출물이 이용자에게 직접 노출됩니다.\"],\"conditions\":[\"월 비용 상한과 비용 부담 부서 지정\"],\"retroactive\":[],\"departments\":[[\"cs_policy\",[\"산출물이 이용자에게 나갑니다\"],[\"이용자 대상 문구 기준(확정할 수 없는 약속 금지 등)\",\"발송 전 검토 책임자 확인\"]]],\"note\":\"\"}",
    "generatedAt": "2026-12-13T06:43:46.945Z",
    "documentsGeneratedAt": "2026-12-13T07:18:26.684Z"
  }
};
