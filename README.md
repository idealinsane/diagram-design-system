# Diagram Design System

Mermaid 원본과 JSON 설정을 읽어 편집 가능한 Excalidraw 장면과 정적 이미지를 만든다. 변환 중에는 LLM이나 외부 서비스를 호출하지 않는다.

## 설계 지침

[설계 지침과 모드 선택표](references/design-rules.md)를 기준으로 그림을 설계하고 검증한다. 모드는 주제가 아니라 그림이 답할 질문으로 고른다. CLI가 자동으로 선택하지 않는다.

1. [L1 전체 공통 원칙](references/design-rules.md#l1-전체-공통-원칙)으로 원본에서 보존할 정보와 출력 기준을 정한다.
2. [L2 기능별 공통 규칙](references/design-rules.md#l2-기능별-공통-규칙) 중 선택표의 항목을 조합한다.
3. [L3 다이어그램별 규칙](references/design-rules.md#l3-다이어그램별-규칙)에서 해당 모드의 입력과 제약을 확인한다.

모드 바로가기: [flow](references/design-rules.md#flow) · [hierarchy](references/design-rules.md#hierarchy) · [sequence](references/design-rules.md#sequence) · [topology](references/design-rules.md#topology) · [structure](references/design-rules.md#structure) · [timeline](references/design-rules.md#timeline) · [memory](references/design-rules.md#memory)

`flow`와 `hierarchy`는 [자동 분기 정렬과 `column_pairs`](references/design-rules.md#f2-분기-정렬)를 지원한다. 설계 규칙을 바꿀 때는 위 문서에서 공통으로 적용되는 가장 높은 계층을 한 번만 수정한다. 이 안내에는 설치·실행 방법과 예제 경로만 둔다.

## 스킬로 사용하기

[SKILL.md](SKILL.md)와 [설계 지침](references/design-rules.md)은 저장소와 설치본이 함께 쓴다. 저장소에서 직접 사용할 때는 저장소 루트가 변환기 루트다. 번들로 설치할 때는 **같은 커밋**에서 아래 파일을 복사한다.

- 스킬 루트: `SKILL.md`와 `references/design-rules.md`를 같은 상대 경로에 둔다.
- 스킬의 `scripts/converter/`: 저장소 루트의 `cli.mjs`, `package.json`, `package-lock.json`, `src/`, `examples/`를 그대로 둔다.

별도의 확장 모듈을 내려받지 않아도 된다. `test/`, `.gitignore`, README는 저장소 관리용이다. 아래 예제는 변환기 루트에서 실행한다.

## 실행

Node.js, npm, Chromium 계열 브라우저가 필요하다. 변환기 루트에서 `npm ci`를 실행한다. 표준 경로의 macOS Chrome은 자동으로 감지한다. 그 외에는 `CHROME_PATH`를 브라우저 실행 파일로 설정하거나 `npx playwright-core install chromium`을 실행한다.

```text
node cli.mjs <mode> <input.mmd> <config.json> <output.excalidraw> [--svg <output.svg>] [--png <output.png>] [--layers <new-directory>]
```

- `.excalidraw`는 필수다. `--svg`는 원본 SVG, `--png`는 같은 SVG의 3배 크기 PNG를 저장한다. PNG의 한 변은 최대 32,767픽셀, 전체는 최대 48,000,000픽셀이다.
- `--layers`의 사용 조건과 결과물은 [topology](references/design-rules.md#topology)를 따른다. 출력 경로의 상위 폴더를 미리 만들고 결과 파일과 레이어 폴더에는 새 이름을 사용한다. 기존 결과는 덮어쓰지 않는다.
- 모든 Mermaid 문법을 지원하지는 않는다. [입력 예제](examples/)와 모드별 설정을 참고한다.

## 예제

아래 명령은 각각 독립적으로 실행할 수 있다. 첫 번째는 [구성 관계](examples/topology.mmd)와 [배치 설정](examples/topology.json), 두 번째는 [도서관 예약](examples/topology-layers.mmd)과 [주석·순서 설정](examples/topology-layers.json)을 쓴다.

```sh
node cli.mjs topology examples/topology.mmd examples/topology.json topology.excalidraw --svg topology.svg
node cli.mjs topology examples/topology-layers.mmd examples/topology-layers.json library.excalidraw --svg library.svg --png library.png --layers library-layers
```

[객체 원본](examples/job.mmd)에 [참조 설정](examples/structure.json) 또는 [바이트 배치](examples/memory.json)를 적용할 수 있다. 시간 예제는 [구간 원본](examples/work.mmd)과 [시간축 설정](examples/timeline.json)을 쓴다.

```sh
node cli.mjs structure examples/job.mmd examples/structure.json structure.excalidraw --svg structure.svg
node cli.mjs memory examples/job.mmd examples/memory.json memory.excalidraw --svg memory.svg
node cli.mjs timeline examples/work.mmd examples/timeline.json timeline.excalidraw --svg timeline.svg
```

[순서도 예제](references/design-rules.md#flow), [같은 원본의 계층도 설정](references/design-rules.md#hierarchy)과 [시퀀스 예제](references/design-rules.md#sequence)는 지침에서 바로 복사할 수 있다.

저장소의 테스트는 의존성과 브라우저를 준비한 뒤 저장소 루트에서 `node --test`로 실행한다.
