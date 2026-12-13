#!/usr/bin/env bash
# src/ 를 묶어 Lambda 함수 코드와 환경 변수를 갱신한다. 이미 만들어 둔 함수와 DynamoDB 테이블(docs/contract.md 5절)을 전제로 하며 리소스 생성은 포함하지 않는다.
set -euo pipefail
cd "$(dirname "$0")/.."

FN="${FN:-ax-review-demo}"
REGION="${REGION:-ap-southeast-2}"

node --test "test/*.test.mjs"
python scripts/package.py

aws lambda update-function-code --region "$REGION" --function-name "$FN" \
  --zip-file fileb://build/function.zip --query 'LastUpdateStatus' --output text
aws lambda wait function-updated-v2 --region "$REGION" --function-name "$FN"

aws lambda update-function-configuration --region "$REGION" --function-name "$FN" \
  --timeout 90 --memory-size 512 \
  --environment "Variables={USAGE_TABLE=ax-review-demo-usage,DAILY_LIMIT=${DAILY_LIMIT:-200}}" \
  --query 'LastUpdateStatus' --output text
aws lambda wait function-updated-v2 --region "$REGION" --function-name "$FN"

URL=$(aws lambda get-function-url-config --region "$REGION" --function-name "$FN" --query FunctionUrl --output text)
echo "배포 완료: $URL"
curl -s "${URL}api/health"; echo
