# Diagram Design System

Mermaid 원본과 JSON 설정을 읽어 편집 가능한 Excalidraw 장면과 정적 이미지를 만든다. 변환 중에는 LLM이나 외부 서비스를 호출하지 않는다.

## 설계 지침

[설계 지침과 모드 선택표](references/design-rules.md)를 기준으로 그림을 설계하고 검증한다. 모드는 주제가 아니라 그림이 답할 질문으로 고른다. CLI가 자동으로 선택하지 않는다. 정형 모드에 맞추기 어려우면 `free`에서 자유형 시각 구조를 설계한다. 자유형 설계에서는 유추적 부호화를 매번 시도하고 의미 있는 구조만 선별하여 채택한다. 결과물에 유추를 강제하지 않으며 렌더러는 의미를 추론하지 않는다.

1. [L1 전체 공통 원칙](references/design-rules.md#l1-전체-공통-원칙)으로 원본에서 보존할 정보와 출력 기준을 정한다.
2. [L2 기능별 공통 규칙](references/design-rules.md#l2-기능별-공통-규칙) 중 선택표의 항목을 조합한다.
3. [L3 다이어그램별 규칙](references/design-rules.md#l3-다이어그램별-규칙)에서 해당 모드의 입력과 제약을 확인한다.

모드 바로가기: [flow](references/design-rules.md#flow) · [hierarchy](references/design-rules.md#hierarchy) · [sequence](references/design-rules.md#sequence) · [topology](references/design-rules.md#topology) · [structure](references/design-rules.md#structure) · [timeline](references/design-rules.md#timeline) · [memory](references/design-rules.md#memory) · [free](references/design-rules.md#free)

`flow`와 `hierarchy`는 [자동 분기 정렬과 `column_pairs`](references/design-rules.md#f2-분기-정렬)를 지원한다. 설계 규칙을 바꿀 때는 위 문서에서 공통으로 적용되는 가장 높은 계층을 한 번만 수정한다. 이 안내에는 설치·실행 방법과 예제 경로만 둔다.

## 플러그인으로 사용하기

이 공개 저장소 자체가 두 플랫폼의 Git 마켓 `idealinsane-diagrams`이자 플러그인 `diagram-design-system`이다. 공개 마켓 등록이나 별도 소스 복사가 필요 없다. [공통 진입점](skills/draw/SKILL.md)은 루트의 [스킬](SKILL.md), [설계 지침](references/design-rules.md), [변환기](cli.mjs)를 그대로 사용한다. 훅이나 MCP 서버는 등록하지 않는다.

공개 저장소이므로 HTTPS로 설치·업데이트할 때 Git 인증은 필요하지 않다. HTTPS 대신 SSH를 사용하려면 아래 Git URL만 해당 저장소의 SSH 주소로 바꾼다. 토큰을 URL에 넣지 않는다. 렌더링에는 [실행 환경](#실행)이 필요하다. Claude Code는 캐시를 만들 때 잠금 파일로 npm 의존성을 설치할 수 있다. 에이전트는 설치본을 수정하지 않고 임시 사본에서 실행하며, 필요한 패키지를 내려받을 때는 네트워크가 필요할 수 있다.

### Claude Code

Claude Code 2.1.358에서 검증한 명령이다. 터미널에서 처음 한 번 실행한다. `--marketplace`가 마켓 등록도 처리한다.

```sh
claude plugin install diagram-design-system --marketplace https://github.com/idealinsane/diagram-design-system.git
```

새 세션에서 `/diagram-design-system:draw 도서관 예약 과정을 순서도로 그려 줘`처럼 호출한다. 설치 여부와 버전은 `claude plugin details diagram-design-system@idealinsane-diagrams`로 확인한다.

**업데이트**

```sh
claude plugin marketplace update idealinsane-diagrams && claude plugin update diagram-design-system@idealinsane-diagrams
```

먼저 마켓의 최신 목록을 가져온 뒤 설치본을 바꾼다. 마켓만 새로고침하거나 이전 목록을 기준으로 검사하면 예전 버전이 남을 수 있다. 실행 중인 세션에는 `/reload-plugins`로 반영하거나 새 세션을 시작한다. 직접 추가한 이 마켓의 자동 업데이트는 기본적으로 꺼져 있다. 원하면 `/plugin` → **Marketplaces** → `idealinsane-diagrams`에서 켠다. SSH 등 인증이 필요한 URL을 사용하는 경우 백그라운드에서도 인증이 작동해야 한다. [Claude Code 플러그인 관리](https://code.claude.com/docs/en/plugins/install)

### Codex CLI

터미널에서 처음 한 번 실행한다.

```sh
codex plugin marketplace add https://github.com/idealinsane/diagram-design-system.git --ref main
codex plugin add diagram-design-system@idealinsane-diagrams
```

새 세션에서 `diagram-design-system:draw` 스킬을 선택하거나 “Diagram Design System으로 도서관 예약 과정을 순서도로 그려 줘”라고 요청한다. `codex plugin list --marketplace idealinsane-diagrams --json`에서 설치 버전과 `enabled`를 확인한다.

**업데이트**

```sh
codex plugin marketplace upgrade idealinsane-diagrams
```

Git으로 등록한 이 마켓에서는 Codex CLI 0.180.0으로 마켓과 설치본이 함께 갱신되는 것을 확인했다. 새 세션에서 사용한다. 백그라운드 자동 갱신을 전제로 하지 않는다. 로컬 폴더로 등록한 마켓은 이 명령으로 Git을 가져오지 않는다. [Codex 마켓 명령](https://developers.openai.com/codex/cli/reference#codex-plugin-marketplace)

### 새 플러그인 버전 배포

두 플랫폼 모두 `main`을 사용한다. 배포할 변경과 **더 높은 버전**을 같은 커밋에 포함한다. 같은 버전으로 코드를 바꾸면 기존 캐시에 반영되지 않을 수 있다. 버전은 두 플러그인 매니페스트에만 두고 마켓 항목에는 중복 기재하지 않는다. 아래 `1.0.1`은 예시다.

```sh
node scripts/sync-plugins.mjs 1.0.1
node scripts/sync-plugins.mjs --check
claude plugin validate --strict .claude-plugin/plugin.json
claude plugin validate --strict .claude-plugin/marketplace.json
node --test
```

[동기화 도구](scripts/sync-plugins.mjs)는 [Claude 매니페스트](.claude-plugin/plugin.json)의 공통 메타데이터를 [Codex 매니페스트](.codex-plugin/plugin.json)에 복사하고, 루트 스킬의 호출 설명을 `draw`에 반영한다. 별도 설치나 커밋, 태그 생성, 푸시는 하지 않는다. 변경 파일과 [Claude 마켓](.claude-plugin/marketplace.json)·[Codex 마켓](.agents/plugins/marketplace.json) 연결을 확인한 뒤 배포한다. 플러그인 관리 명령은 다른 플랫폼이나 수동으로 복사한 Aside 스킬을 갱신하지 않는다.

## 스킬로 사용하기

[SKILL.md](SKILL.md)와 [설계 지침](references/design-rules.md)은 저장소와 설치본이 함께 쓴다. 저장소에서 직접 사용할 때는 저장소 루트가 변환기 루트다. 번들로 설치할 때는 **같은 커밋**에서 아래 파일을 복사한다.

- 스킬 루트: `SKILL.md`와 `references/design-rules.md`를 같은 상대 경로에 둔다.
- 스킬의 `scripts/converter/`: 저장소 루트의 `cli.mjs`, `package.json`, `package-lock.json`, `src/`, `examples/`를 그대로 둔다.

별도의 확장 모듈을 내려받지 않아도 된다. `test/`, `.gitignore`, README는 저장소 관리용이다. 아래 예제는 변환기 루트에서 실행한다.

## 실행

Node.js, npm, Chromium 계열 브라우저가 필요하다. 직접 실행할 때는 변환기 루트에서 `npm ci --ignore-scripts --no-audit --no-fund`를 실행한다. 표준 경로의 macOS Chrome은 자동으로 감지한다. 그 외에는 `CHROME_PATH`를 브라우저 실행 파일로 설정하거나 `npx playwright-core install chromium`을 실행한다.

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

## 지속적 통합(CI)

GitHub Actions의 [CI](.github/workflows/ci.yml)는 브랜치 push, main 대상 PR 업데이트, 수동 실행 시 잠금 파일로 의존성을 설치하고 Chromium 및 한글 글꼴을 준비한 뒤 플러그인 메타데이터와 전체 자동 테스트를 확인한다. 결과는 저장소의 Actions 탭에서 확인한다. LLM의 의미 해석과 시각적 적절성은 결정론적 변환 테스트와 별도로 검토한다.
