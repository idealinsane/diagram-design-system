# judgment

적용할 공통 원칙과 기능별 규칙은 [선택표](../design-rules.md)를 따른다.

관측 근거에서 추론을 거쳐 대표 답에 이르는 주 경로와, 기각·보류·미검증한 대안을 한 장에 표현한다. 절차 자체가 아니라 **판단의 근거와 대안의 지위**가 질문일 때 쓴다. 다른 정형 모드에 맞추기 어려운 판단 구조를 표현하기 위한 전용 모드다. Mermaid 원본 대신 판단 모델 JSON 하나를 입력한다.

```json
{
  "steps": [
    {"id": "records", "label": "확인된 기록", "role": "evidence"},
    {"id": "meaning", "label": "결합한 정보", "role": "inference", "relation": "근거"},
    {"id": "answer", "label": "대표 답", "role": "answer", "relation": "판단"}
  ],
  "alternatives": [
    {"id": "other", "label": "다른 설명", "from": "records", "status": "rejected", "relation": "비교"}
  ],
  "emphasis": "blue"
}
```

```sh
node cli.mjs judgment examples/judgment.json judgment.excalidraw --svg judgment.svg
```

- `steps`는 2~6개다. `id`는 영문자·숫자·밑줄만 쓰고 겹치지 않는다. `label`은 한 줄로 쓴다. `role`은 `evidence`, `inference`, `answer` 중 하나이며 마지막 하나만 `answer`다. 앞에는 `evidence`가 하나 이상 있어야 한다. 두 번째 이후 항목의 선택 `relation`은 바로 앞 단계에서 오는 화살표 라벨이다.
- `alternatives`는 0~6개다. 각 항목은 `id`, `label`, 기존 `steps`의 `id`인 `from`, 선택 `status`, 선택 `relation`을 가진다. `status`는 `rejected`(기각), `held`(보류), `unverified`(미검증), `alternative`(대안) 중 하나다. 상자에는 `상태 · label` 형식으로 표시한다.
- 선택 `emphasis`는 `blue`, `red`, `none` 중 하나이며 생략하면 `none`이다. 지정하면 `answer` 상자 하나만 강조한다. F8의 강조 비율 제한을 따른다.
- `steps`는 왼쪽에서 오른쪽으로 이어지는 주 경로다. `alternatives`는 각 `from` 단계에서 직접 이어지는 보조 경로이며, 한 장에 하나의 질문만 답한다. alternatives가 없으면 보조 레인을 그리지 않는다.
- 여러 단계를 거치는 별도 절차, 서로 다른 질문의 결론, 시간에 따른 여러 차례의 검토는 이 모드에 섞지 않는다. 질문별로 그림을 나누거나 별도 검토 이력으로 적는다.
- 배치와 라벨 검사는 [flow](flow.md)의 같은 엔진을 따른다. 의미가 `steps`와 `alternatives`의 역할로 확정된 그림에는 임의의 노드·화살표를 더하지 않는다. 표현이 이 계약을 벗어나면 [free](free.md)나 별도 그림을 검토한다.
