# Mermaid → Excalidraw
Mermaid 원본과 배치 설정을 읽어 편집 가능한 Excalidraw 파일로 변환한다. 변환 중에 LLM이나 외부 서비스를 호출하지 않는다.

```sh
npm ci
node cli.mjs <flow|sequence|hierarchy> <input.mmd> <config.json> <output.excalidraw>
```

Chrome이 기본 위치에 없으면 `CHROME_PATH`를 지정하거나 `npx playwright-core install chromium`으로 브라우저를 설치한다. `--svg <output.svg>`을 붙이면 SVG도 저장한다. 기존 결과는 덮어쓰지 않는다.

| 모드 | 지원하는 원본 | 설정 JSON |
| --- | --- | --- |
| `flow` | `flowchart LR`, 별도 선언한 사각 노드, 직선 화살표와 선택적 연결 라벨 | `main`: 주 흐름의 노드 ID 배열. 선택 사항 `emphasis`: `nodes`, `edges` 색상 사전. 색은 `blue` 또는 `red`, 엣지 키는 `from->to`. |
| `sequence` | `sequenceDiagram`, 별칭을 지정한 참여자, `->>`·`-->>`, 중첩되지 않은 `alt/else/end` | 메시지 순서의 배열 또는 아래의 `messages`·`participant_groups` 객체. 각 메시지는 `from`, `to`, `text`, `role`을 지정. `request`·`handoff`는 실선, `response`·`notice`는 점선. |
| `hierarchy` | `flowchart LR`, 각 큰 단계에 주 경로와 분기 하나, 순차 연결 | `phases`: `id`, `name`, `nodes` 객체 배열. `main_path`: 주 흐름 노드 ID 배열. `hierarchy`: 단계 ID별 하위 트리. 각 항목은 노드 ID 또는 `id`, `title`, `items` 그룹이다. |

하위 그룹은 필요한 곳에만 지정한다. 계층형 모드에서 원본이 조건 없는 끝→다음 시작 연결을 명시할 때만 영역 사이 중복 표기를 생략한다. 화살표 라벨은 편집 파일에서 화살표에 붙으며, 흰 배경 처리는 순서도 SVG 내보내기에만 적용된다. 모든 Mermaid 문법을 지원하지는 않는다.

## 시퀀스 참여자 배치

소속이 같은 참여자 **열**을 나란히 배치한다. 메시지 순서, 송수신자, 실선·점선, `alt/else` 조건은 바뀌지 않는다. 그룹마다 별도 상자나 연결선을 추가하지 않는다.

### 자동 배치

모든 참여자 별칭이 비어 있지 않은 `[소속명]`으로 시작하면 같은 이름끼리 묶는다. 소속의 이름과 개수에는 제한이 없다. **먼저 선언된 소속이 왼쪽**에 오고, 소속 안에서는 선언 순서를 유지한다. 첫 메시지를 보낸 사람이나 특정 역할명에 우선순위를 주지 않는다.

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

- 비교할 때만 첫 대괄호 안의 앞뒤 공백을 제거하고 유니코드 NFC 정규화 후 소문자로 변환한다. 원래 표시는 유지한다. 번역이나 동의어는 자동으로 합치지 않는다.
- 한 명이라도 접두사가 없거나, 비었거나, 제대로 닫히지 않으면 전체 선언 순서를 유지한다. 통신 방향이나 프로토콜로 소속을 추정하지 않는다.

### 수동 배치와 원래 순서 고정

별칭을 바꾸지 않고 묶거나 다른 순서로 배치하려면 위 배열을 `messages`에 넣고 같은 객체에 `"participant_groups": [["P"],["C","B"],["W","D"]]`를 지정한다. 이 예에서는 협력사를 맨 왼쪽에 둔다. 모든 ID를 한 번씩만 넣고 빈 그룹은 허용하지 않는다. 대괄호가 소속 표기가 아니거나 원래 순서를 고정하려면 `"participant_groups": false`를 쓴다. 명시한 설정이 자동 배치보다 우선한다.

테스트: 의존성과 Chrome을 준비한 뒤 `node --test`를 실행한다.
