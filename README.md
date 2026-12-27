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

참여자 **열**만 소속별로 모은다. 메시지 순서, 송수신자, 실선·점선, `alt/else` 조건은 그대로 유지한다.

- 모든 참여자 별칭이 `[공격자]` 또는 `[피해자]`로 시작하면 공격자를 왼쪽, 피해자를 오른쪽에 모은다. `[Attacker]`와 `[Victim]`도 대소문자 구분 없이 지원한다. 같은 쪽에서는 선언 순서를 유지한다.
- 예를 들어 `[공격자] Client`, `[피해자] 웹서버`, `[피해자] JVM`, `[공격자] LDAP`는 왼쪽부터 `Client`, `LDAP`, `웹서버`, `JVM` 순으로 배치된다.
- 표기가 없거나 일부만 있으면 원래 순서를 유지한다. 프로토콜이나 요청 방향만으로 소속을 추정하지 않는다.

기존 메시지 배열을 그대로 써도 된다. 다른 소속을 묶거나 열 순서를 직접 정할 때는 아래처럼 `messages`와 `participant_groups`를 지정한다.

입력에서는 두 소속이 섞여 있지만 변환 후에는 고객 앱과 고객 브라우저가 왼쪽, 서비스 API와 작업 큐가 오른쪽에 놓인다.

```text
sequenceDiagram
participant C as 고객 앱
participant W as 서비스 API
participant B as 고객 브라우저
participant Q as 작업 큐
C->>W: 신청
W->>Q: 작업 전달
W-->>B: 상태 알림
```

```json
{
  "messages": [
    {"from":"C","to":"W","text":"신청","role":"request"},
    {"from":"W","to":"Q","text":"작업 전달","role":"handoff"},
    {"from":"W","to":"B","text":"상태 알림","role":"notice"}
  ],
  "participant_groups": [["C","B"],["W","Q"]]
}
```

명시한 그룹과 그룹 내부의 ID 순서가 자동 배치보다 우선한다. 빈 그룹 없이 모든 참여자 ID를 정확히 한 번씩 적는다. 자동 배치를 끄고 원본 선언 순서를 고정하려면 `"participant_groups": false`를 쓴다. 그룹마다 별도 상자나 연결선을 추가하지 않는다.

테스트: 의존성과 Chrome을 준비한 뒤 `node --test`를 실행한다.
