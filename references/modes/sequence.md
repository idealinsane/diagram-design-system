# sequence

적용할 공통 원칙과 기능별 규칙은 [선택표](../design-rules.md)를 따른다.

새 그림은 객체 설정 `{"spacing":"compact","messages":[...]}`를 사용한다. 참여자 순서를 보존하고 메시지 라벨이 놓이는 실제 열 사이에만 필요한 폭을 확보한다. 같은 참여자 쌍의 메시지는 동일한 두 생명선을 공유하므로 개별 길이를 달리하지 않는다. 조건 헤더와 화살촉도 가리지 않는다. 기존 배열 설정, 설정 생략 또는 `"standard"`는 기존 간격이다.

`sequenceDiagram`의 참여자를 메시지 전에 `participant ID as 별칭`으로 선언한다. 예: `participant A as 요청자`. 서로 다른 참여자 사이의 `->>`와 `-->>`, 중첩되지 않은 `alt/else/end`를 사용한다. 설정은 메시지 순서대로 `{from,to,text,role}`을 적은 배열이다. `request`·`handoff`는 실선, `response`·`notice`는 점선이다. 송신자와 수신자는 선 모양과 별개다.

소속을 아는 새 그림은 모든 별칭 앞에 `[소속명]`을 쓴다. 소속 수와 이름은 자유롭다. 먼저 선언한 소속을 왼쪽에 두고 그룹 내 선언 순서를 유지한다. 첫 메시지 발신자를 기준으로 삼지 않는다. 비교할 때만 접두사의 앞뒤 공백을 제거하고 유니코드 NFC 정규화와 소문자 변환을 한다. 번역명이나 동의어는 합치지 않는다. 접두사 하나라도 빠지거나 비어 있거나 잘못 닫히면 전체 선언 순서를 유지한다.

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

열만 이동한다. 메시지 순서, 송수신자, 조건 분기, 실선·점선을 보존하고 내부 호출이 소속 안에 남는지, 라벨이 생명선을 침범하지 않는지, 조건 프레임이 해당 참여자들을 포함하는지 확인한다.
