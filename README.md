# Mermaid → Excalidraw
Mermaid 원본과 배치 설정을 읽어 편집 가능한 Excalidraw 파일로 변환한다. 변환 중에 LLM이나 외부 서비스를 호출하지 않는다.

```sh
npm ci
node cli.mjs <flow|sequence|hierarchy|topology|structure|timeline|memory> <input.mmd> <config.json> <output.excalidraw>
```

Chrome이 기본 위치에 없으면 `CHROME_PATH`를 지정하거나 `npx playwright-core install chromium`으로 브라우저를 설치한다. `--svg <output.svg>`로 원본 SVG를, `--png <output.png>`로 같은 SVG의 3배 크기 PNG를 저장할 수 있다. 저장할 상위 폴더는 미리 만들고 출력 파일과 레이어 폴더에는 새 경로를 사용한다. 기존 결과는 덮어쓰지 않는다.

| 모드 | 지원하는 원본 | 설정 JSON |
| --- | --- | --- |
| `flow` | `flowchart LR`, 별도 선언한 사각 노드, 직선 화살표와 선택적 연결 라벨 | `main`: 주 흐름의 노드 ID 배열. 선택 사항 `emphasis`: `nodes`, `edges` 색상 사전. 색은 `blue` 또는 `red`, 엣지 키는 `from->to`. |
| `sequence` | `sequenceDiagram`, 별칭을 지정한 참여자, `->>`·`-->>`, 중첩되지 않은 `alt/else/end` | 메시지 순서의 배열 또는 아래의 `messages`·`participant_groups` 객체. 각 메시지는 `from`, `to`, `text`, `role`을 지정. `request`·`handoff`는 실선, `response`·`notice`는 점선. |
| `hierarchy` | `flowchart LR`, 각 큰 단계에 주 경로와 분기 하나, 순차 연결 | `phases`: `id`, `name`, `nodes` 객체 배열. `main_path`: 주 흐름 노드 ID 배열. `hierarchy`: 단계 ID별 하위 트리. 각 항목은 노드 ID 또는 `id`, `title`, `items` 그룹이다. |
| `topology` | `flowchart LR`, 주체·자산과 방향이 있거나 없는 연결 | `columns`에 열과 행을 지정한다. 선택: 경계 `split`·`barrier`, 주석과 순서 `layers`. |
| `structure` | `classDiagram`, 필드와 포인터 참조 | 선택: `names`, `types`, `values`, `arrays`, `sizes`. |
| `timeline` | `gantt`, 섹션별 정수 시작·종료 시각 | 선택: `unit`, `origin`, `step`, `labels`, `focus`, `overlap`. |
| `memory` | `classDiagram`, 한 객체의 필드 | `target`(클래스가 여러 개일 때), `abi.size`, `abi.fields`. |

하위 그룹은 필요한 곳에만 지정한다. 계층형 모드에서 원본이 조건 없는 끝→다음 시작 연결을 명시할 때만 영역 사이 중복 표기를 생략한다. 화살표 라벨은 편집 파일에서 화살표에 붙으며, 라벨 뒤의 흰 배경은 SVG 내보내기 단계에서 처리한다. 모든 Mermaid 문법을 지원하지는 않는다.

## 유형과 표기 선택

먼저 독자가 그림에서 무엇을 읽어야 하는지 결정한다. CLI는 주제나 Mermaid 문법만 보고 모드를 자동으로 선택하지 않는다. 시나리오의 주체·자산·경계와 연결은 `topology`, 절차와 분기는 `flow`, 주체 간 메시지 순서는 `sequence`, 단계 안의 하위 그룹과 경로는 `hierarchy`를 쓴다. **어느 필드가 무엇을 가리키는지**는 `structure`, **언제 얼마나 겹치는지**는 `timeline`, **어느 바이트를 차지하는지**는 `memory`로 표현한다. 같은 원본도 질문에 따라 다르게 배치한다.

그림을 읽는 데 필요한 이름, 연결, 눈금, 단위만 남긴다. 주변에 이미 있는 제목, 전체 크기의 반복, 플랫폼과 정렬 조건, 예시라는 설명을 빈 공간에 채우지 않는다. 설명이 필요하면 우선 본문에 둔다. `structure`·`timeline`·`memory`에서는 JSON의 `title`(왼쪽)과 `note`(오른쪽)를 각각 명시할 때만 표시한다. 둘 다 생략하면 제목 행도 없다. 단독 그림의 식별이나 환경별 비교에 필요한 경우에만 사용한다. 예: `"title":"struct Job"`. 노드 이름은 한 줄로 입력한다. 토폴로지의 긴 주석은 변환기가 글자 폭을 측정해 줄을 나눈다.

```sh
node cli.mjs structure examples/job.mmd examples/structure.json structure.excalidraw --svg structure.svg
node cli.mjs timeline examples/work.mmd examples/timeline.json timeline.excalidraw --svg timeline.svg
node cli.mjs memory examples/job.mmd examples/memory.json memory.excalidraw --svg memory.svg
```

### 토폴로지와 자동 배치 (`topology`)

**색은 강조를 지정한 곳에만 쓴다.** 기본 도형, 아이콘, 경계, 번호, 화살표는 무채색이다. `flow`의 `emphasis`, `timeline`의 `focus`, `topology`의 `:::focus` 또는 `layers.emphasis`로 읽는 사람이 주목할 대상을 명시한다. 레이어나 구역을 구분하려고 자동으로 색을 넣지 않는다.

**방향은 배치가 아니라 입력을 따른다.** 방향이 확인된 연결은 문구가 없어도 `A --> B`, 단순 관계는 `A --- B`로 쓴다. `A -->|신청| B`처럼 라벨을 붙일 수 있다. 화살표 방향과 실선·점선은 별개다. 주석 지시선이나 사건 순서로 새 연결을 만들지 않는다.

```sh
node cli.mjs topology examples/topology.mmd examples/topology.json topology.excalidraw --svg topology.svg
node cli.mjs topology examples/topology-layers.mmd examples/topology-layers.json library.excalidraw --svg library.svg --png library.png --layers library-layers
```

**기본 구성.** [노드와 연결](examples/topology.mmd)은 `flowchart LR` 아래에 `A["이름"]` 형식의 선언과 연결을 한 줄에 하나씩 적는다. [배치 설정](examples/topology.json)의 `columns`에 왼쪽부터 각 노드를 한 번씩 넣는다. `["A"]`는 한 열의 가운데, `["B","C"]`는 위아래, `[null,"D"]`는 아래 칸만 사용한다. 연결은 이웃한 열 사이에서만 지원한다. 배치를 맞추기 위해 없는 장비를 추가하지 않는다.

- 일반 노드는 상자다. 아이콘은 `:::icon_operator`, `:::icon_workstation`, `:::icon_server`, `:::icon_mail`, `:::icon_internet`으로 명시한다. `class A,B icon_server`처럼 여러 노드에 한 번에 지정할 수도 있다. `:::focus`는 의도적으로 강조할 상자에만 쓴다.
- `split`은 같은 열의 상하 행을 나누고, `barrier`는 지정한 노드 앞에 세로 경계를 둔다. 바로 다음 열의 한 행에만 경계가 필요하면 `row`를 `upper` 또는 `lower`로 지정한다. `dashed`는 점선으로 표시할 연결의 0부터 시작하는 인덱스 배열이다.

**주석과 순서.** [도서관 예약 예제](examples/topology-layers.mmd)의 [설정](examples/topology-layers.json)은 포털 한 곳에 주석 두 개를 단다. 사건·기능·영향은 자산으로 만들지 않고 `layers` 안에 넣는다. 좌표를 지정하지 않아도 변환기가 같은 자산을 가리키는 지점을 나눠 잡고 글자 폭과 장애물을 고려해 배치한다.

- `annotations`: 주석 1~40개. 각 항목의 `id`는 고유한 주석 ID, `anchor`는 실제 노드 ID, `heading`은 제목이다. 설명 `detail`은 선택 사항이다.
- `order`: 순서가 확인된 경우에만 모든 주석 ID를 시간순으로 한 번씩 넣는다. 번호와 화살표는 이 순서를 따른다. 생략하면 순서 레이어도 없다.
- `directionalLeaders`: 주석에서 자산을 향하는 화살촉이 필요한 주석 ID만 넣는다. 나머지 지시선은 점으로 끝난다.
- `emphasis`: 예를 들어 `{"heading":"verify"}`는 해당 제목만 진한 빨강(`#9d0924`)으로 표시한다. 필요하면 `color`에 `#RRGGBB`를 지정한다.

기본 결과는 모든 활성 레이어를 겹친 정적 그림과 편집 가능한 장면이다. `--layers <새 폴더>`는 `topology`에서 `layers.annotations`와 `--svg`를 함께 쓸 때만 사용한다. 같은 좌표와 크기의 투명한 `topology.svg`, `annotations.svg`, 선택적 `order.svg`가 추가된다. `--png`를 지정하면 각각의 PNG도 만든다. 따로 자르지 않고 순서대로 겹치면 합성본과 같은 위치에 놓인다.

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
