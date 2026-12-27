# Mermaid → Excalidraw
Mermaid 원본과 배치 설정을 읽어 편집 가능한 Excalidraw 파일로 변환한다. 변환 중에 LLM이나 외부 서비스를 호출하지 않는다.

```sh
npm ci
node cli.mjs <flow|sequence|hierarchy|structure|timeline|memory> <input.mmd> <config.json> <output.excalidraw>
```

Chrome이 기본 위치에 없으면 `CHROME_PATH`를 지정하거나 `npx playwright-core install chromium`으로 브라우저를 설치한다. `--svg <output.svg>`을 붙이면 SVG도 저장한다. 기존 결과는 덮어쓰지 않는다.

| 모드 | 지원하는 원본 | 설정 JSON |
| --- | --- | --- |
| `flow` | `flowchart LR`, 별도 선언한 사각 노드, 직선 화살표와 선택적 연결 라벨 | `main`: 주 흐름의 노드 ID 배열. 선택 사항 `emphasis`: `nodes`, `edges` 색상 사전. 색은 `blue` 또는 `red`, 엣지 키는 `from->to`. |
| `sequence` | `sequenceDiagram`, 별칭을 지정한 참여자, `->>`·`-->>`, 중첩되지 않은 `alt/else/end` | 메시지 순서의 배열 또는 아래의 `messages`·`participant_groups` 객체. 각 메시지는 `from`, `to`, `text`, `role`을 지정. `request`·`handoff`는 실선, `response`·`notice`는 점선. |
| `hierarchy` | `flowchart LR`, 각 큰 단계에 주 경로와 분기 하나, 순차 연결 | `phases`: `id`, `name`, `nodes` 객체 배열. `main_path`: 주 흐름 노드 ID 배열. `hierarchy`: 단계 ID별 하위 트리. 각 항목은 노드 ID 또는 `id`, `title`, `items` 그룹이다. |
| `structure` | `classDiagram`, 필드와 포인터 참조 | 선택: `names`, `types`, `values`, `arrays`, `sizes`. |
| `timeline` | `gantt`, 섹션별 정수 시작·종료 시각 | 선택: `unit`, `origin`, `step`, `labels`, `focus`, `overlap`. |
| `memory` | `classDiagram`, 한 객체의 필드 | `target`(클래스가 여러 개일 때), `abi.size`, `abi.fields`. |

하위 그룹은 필요한 곳에만 지정한다. 계층형 모드에서 원본이 조건 없는 끝→다음 시작 연결을 명시할 때만 영역 사이 중복 표기를 생략한다. 화살표 라벨은 편집 파일에서 화살표에 붙으며, 흰 배경 처리는 순서도 SVG 내보내기에만 적용된다. 모든 Mermaid 문법을 지원하지는 않는다.

## 유형과 표기 선택

먼저 독자가 그림에서 무엇을 읽어야 하는지 결정한다. CLI는 주제나 Mermaid 문법만 보고 모드를 자동으로 선택하지 않는다. 절차와 분기는 `flow`, 주체 간 메시지 순서는 `sequence`, 단계 안의 하위 그룹과 경로는 `hierarchy`를 쓴다. **어느 필드가 무엇을 가리키는지**는 `structure`, **언제 얼마나 겹치는지**는 `timeline`, **어느 바이트를 차지하는지**는 `memory`로 표현한다. 같은 원본도 질문에 따라 다르게 배치한다.

그림을 읽는 데 필요한 이름, 연결, 눈금, 단위만 남긴다. 주변에 이미 있는 제목, 전체 크기의 반복, 플랫폼과 정렬 조건, 예시라는 설명을 빈 공간에 채우지 않는다. 설명이 필요하면 우선 본문에 둔다. 새 세 모드에서는 JSON의 `title`(왼쪽)과 `note`(오른쪽)를 각각 명시할 때만 표시한다. 둘 다 생략하면 제목 행도 없다. 단독 그림의 식별이나 환경별 비교에 필요한 경우에만 사용한다. 예: `"title":"struct Job"`. 다이어그램 입력은 한 줄 라벨을 사용한다.

```sh
node cli.mjs structure examples/job.mmd examples/structure.json structure.excalidraw --svg structure.svg
node cli.mjs timeline examples/work.mmd examples/timeline.json timeline.excalidraw --svg timeline.svg
node cli.mjs memory examples/job.mmd examples/memory.json memory.excalidraw --svg memory.svg
```

### 자료구조 관계도 (`structure`)

[객체 선언](examples/job.mmd)과 [표 설정](examples/structure.json). `classDiagram`에서 클래스 선언 순서대로 왼쪽에서 오른쪽으로 표를 놓는다. 클래스 하나가 객체 하나다. 각 선언·필드·닫는 중괄호·관계를 별도 줄에 쓴다. 타입·필드명은 왼쪽, 값은 오른쪽이다. `Buffer* buf`를 선언한 뒤 `Job --> Buffer : buf`를 쓰면 `Job.buf` 값 칸 중앙의 빈 원에서 `Buffer` 헤더로 연결된다. 배열 대상은 첫 원소를 가리킨다. 건너뛰기·역방향·자기 참조는 표 아래로 우회한다.

- `{}`로 시작할 수 있다. 클래스 ID별로 `names`(인스턴스 이름), `types`(표시할 타입, 기본 `struct ID`), `values`(필드별 값), `sizes`(바이트 수)를 필요한 경우만 지정한다. 같은 타입의 여러 인스턴스에는 서로 다른 ID와 같은 `types` 값을 쓴다. 값 `0`과 `false`는 그대로 표시하며 누락된 값을 추정하지 않는다.
- `arrays`는 필드 없는 클래스 ID별 `{"type":"uint8_t","values":["0x41","0x42"]}`이다. 원소 값은 입력 그대로 쓴다. `sizes`가 주어진 객체만 `size: 16 (0x10)` 형식으로 크기를 표시한다.
- 클래스·필드 ID는 영문자, 숫자, 밑줄을 쓴다. `*`가 있는 필드만 연결하며 필드당 대상 하나, 대상 칸당 진입은 최대 3개다. 연결하는 필드의 값은 중복 지정하지 않는다. 상속·메서드·임의 포트는 지원하지 않는다.

### 타임라인 (`timeline`)

[구간 선언](examples/work.mmd)과 [축 설정](examples/timeline.json). `gantt`의 `section`별로 한 레인을 만들고 `이름 :id, 시작, 종료`를 공통 축 위에 놓는다. 끝 숫자는 **소요 시간이 아니라 종료 시각**이다. 구간은 겹치지 않는 시간순 `[시작, 종료)`이며 다른 레인과는 겹칠 수 있다. ID는 전체에서 유일해야 한다. 달력 날짜·상대 의존성이 아닌 0 이상의 정수 눈금을 사용한다. 예시 시간은 실측이 아니다.

- `unit`(기본 `ms`)은 축에만 단위로 붙이며 수치를 자동 변환하지 않는다. `origin` 기본값은 가장 이른 시작 시각이다. `step`을 생략하면 간격을 자동 선택한다. 지정 시 최대 200구간의 양의 정수 간격을 쓴다. `labels`는 레인 순서의 선택적 부제 배열이다.
- `focus`에 정확한 구간 이름을 지정하면 해당 구간만 강조하고 길이를 표시한다. 추가로 `"overlap":true`를 주면 **모든 레인**에서 그 이름이 동시에 활성화된 교집합만 표시한다. 한 레인뿐이거나 경계만 맞닿거나 교집합이 없으면 괄호를 만들지 않는다.

### 메모리 레이아웃 (`memory`)

[같은 객체 선언](examples/job.mmd)과 [바이트 배치](examples/memory.json). 클래스가 여럿이면 `target`에 하나의 ID를 지정한다. `abi.size`는 전체 바이트 수, `abi.fields`는 선언 순서대로 모든 필드의 `name`, 시작 바이트 `off`, 바이트 수 `size`를 기록한 배열이다. C 타입만으로 크기나 정렬을 추정하지 않는다. 예제는 Apple arm64에서 Clang 기본 정렬로 확인한 배치다. 다른 환경에서는 해당 빌드의 `sizeof`와 `offsetof` 등으로 확인한다.

- 필드 사이와 끝의 빈 바이트는 점선 패딩으로 표시한다. `padding_label` 기본값은 `패딩`이다. `+16`은 16바이트 객체의 끝 다음 위치다. `abi.align`은 선택적 전체 정렬 조건이며, `platform`과 함께 자동 출력하지 않는다. 겹치는 필드, 비트 필드, 공용체는 지원하지 않는다.
- 시간·바이트 비율은 라벨 때문에 개별 칸만 늘리는 대신 축 전체를 같은 비율로 조절한다. 너무 촘촘한 바이트 보조 눈금은 생략하되 경계는 유지한다. 축 너비가 32,768을 초과하면 왜곡하는 대신 거절한다. 라벨을 줄이거나 범위를 나눈다.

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
