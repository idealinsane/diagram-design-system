# sequence

적용할 공통 원칙과 기능별 규칙은 [선택표](../design-rules.md)를 따른다.

새 그림은 객체 설정 `{"spacing":"compact","messages":[...]}`를 사용한다. 참여자와 메시지의 의미적 순서를 정하면 라벨 배치와 통로 폭은 변환기가 계산한다.

`sequenceDiagram`의 참여자를 메시지 전에 `participant ID as 별칭`으로 선언한다. 예: `participant A as 요청자`. 서로 다른 참여자 사이의 `->>`와 `-->>`, 중첩되지 않은 `alt/else/end`를 사용한다. 실제 결과가 세 가지 이상이면 같은 `alt` 안에 `else`를 여러 번 사용한다. 설정은 메시지 순서대로 `{from,to,text,role}`을 적은 배열이다. `request`·`handoff`는 실선, `response`·`notice`는 점선이다. 송신자와 수신자는 선 모양과 별개다.

참여자 이름은 짧게 쓰고 어절 단위 두 줄을 넘기지 않는다.

소속을 아는 새 그림은 모든 별칭 앞에 `[소속명]`을 쓴다. 소속 수와 이름은 자유롭다. 먼저 선언한 소속을 왼쪽에 두고 그룹 내 선언 순서를 유지한다. 같은 소속의 표기는 일관되게 쓴다. 번역명이나 동의어가 자동으로 합쳐지지 않는다. 소속명이 빠져 있거나 불명확하면 전체 선언 순서를 유지한다.

```text
sequenceDiagram
participant C as [고객] 앱
participant W as [서비스] API
participant P as [협력사] 큐
participant B as [고객] 웹
participant D as [서비스] DB
B->>W: 신청
W->>D: 저장
W->>P: 전달
W-->>C: 상태 알림
```

```json
[
  {"from":"B","to":"W","text":"신청","role":"request"},
  {"from":"W","to":"D","text":"저장","role":"handoff"},
  {"from":"W","to":"P","text":"전달","role":"handoff"},
  {"from":"W","to":"C","text":"상태 알림","role":"notice"}
]
```

선언은 `C, W, P, B, D` 순이지만 결과는 `C, B`(고객), `W, D`(서비스), `P`(협력사) 순이다.

기존 별칭을 유지하거나 소속명 표기가 다르면 배열을 `messages`에 넣은 객체에 `"participant_groups":[["P"],["C","B"],["W","D"]]`처럼 왼쪽부터 명시한다. 빈 그룹 없이 모든 ID를 한 번씩 쓴다. 명시값은 접두사보다 우선한다. 소속이 불명확하거나 대괄호가 다른 의미라면 `"participant_groups":false`로 원래 순서를 고정한다.

메시지 순서, 송수신자, 소속, 조건 분기와 실선·점선의 의미가 원본과 일치하는지 검토한다.
