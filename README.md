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
| `sequence` | `sequenceDiagram`, 별칭을 지정한 참여자, `->>`·`-->>`, 중첩되지 않은 `alt/else/end` | 메시지 순서의 객체 배열. 각 객체는 `from`, `to`, `text`, `role`을 지정. `request`·`handoff`는 실선, `response`·`notice`는 점선. |
| `hierarchy` | `flowchart LR`, 각 큰 단계에 주 경로와 분기 하나, 순차 연결 | `phases`: `id`, `name`, `nodes` 객체 배열. `main_path`: 주 흐름 노드 ID 배열. `hierarchy`: 단계 ID별 하위 트리. 각 항목은 노드 ID 또는 `id`, `title`, `items` 그룹이다. |

하위 그룹은 필요한 곳에만 지정한다. 계층형 모드에서 원본이 조건 없는 끝→다음 시작 연결을 명시할 때만 영역 사이 중복 표기를 생략한다. 화살표 라벨은 편집 파일에서 화살표에 붙으며, 흰 배경 처리는 순서도 SVG 내보내기에만 적용된다. 모든 Mermaid 문법을 지원하지는 않는다.
