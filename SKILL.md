---
name: "diagram-design-system"
description: "Use idealinsane/diagram-design-system for explicit requests, Mermaid-to-editable-Excalidraw conversion, or diagram creation and revision once selected. Supports flow, judgment evidence diagrams, hierarchy, sequence, layered network topology, data structures, timelines, byte memory layouts, and free-form diagrams."
---

# Diagram Design System

이 스킬을 선택한 대화에서는 주제가 바뀌거나 그림을 수정·추가해도 계속 적용한다. 사용자가 다른 방법을 지정하면 그 범위에서만 전환한다. 설명만 필요한 답변에는 그림을 강제하지 않는다.

## 먼저 읽을 설계 지침

그림을 만들거나 수정하기 전에 [규칙 선택표](references/design-rules.md)를 읽고 그림이 답할 질문에 맞는 모드를 하나 고른다. 다음 문서를 읽고 규칙을 순서대로 적용한다.

1. [L1 전체 공통 원칙](references/common.md): 모든 그림에 적용한다.
2. L2 기능별 공통 규칙: 선택표의 해당 행과 선택한 구조에 적용하도록 명시된 추가 기능 문서를 읽는다.
3. L3 다이어그램별 규칙: 해당 행의 모드 문서를 읽고 입력 형식·제약·추가 검사를 따른다.

선택한 모드의 지원 문법과 제약을 먼저 확인한다. 제약에 맞지 않으면 의미를 보존할 수 있는 다른 모드를 검토하되 사용자가 유형을 지정했다면 임의로 바꾸지 않는다. 선택하지 않은 유형·기능의 문서를 읽을 필요는 없고, 모드가 바뀌면 선택표에서 필요한 문서를 다시 확인한다. 지침은 `references/`에서 계층별로 관리한다. 대화 처리와 실행 환경에만 해당하는 절차는 이 파일에 둔다.

## 변환기 위치

이 문서가 있는 폴더가 기준이다. `scripts/converter/cli.mjs`가 있으면 `scripts/converter/`가 변환기 루트다. Claude Code·Codex 플러그인이나 [GitHub 저장소](https://github.com/idealinsane/diagram-design-system)에서는 이 문서 옆 `cli.mjs`가 있는 폴더가 변환기 루트다. 작업 중인 프로젝트의 동명 파일과 혼동하지 않는다. 어느 형태든 같은 모드·옵션·설계 규칙을 사용한다. 둘 다 없으면 불완전한 설치로 보고하고 임의의 대체 변환기를 사용하지 않는다.

## 실행과 전달

1. 제공된 Mermaid와 설정을 우선 사용한다. 없으면 작업용 임시 폴더에 UTF-8 `.mmd`와 `.json`을 작성한다. 설계 지침의 `examples/` 경로는 변환기 루트 기준이다. Mermaid 파싱 성공만으로 변환 가능하다고 판단하지 않는다.
2. 프로젝트 현황을 그릴 때는 환경에 따라 근거를 확인한다. Aside에서는 `aside` 스킬로 관련 세션과 작업 중인 에이전트를 확인한다. 다른 환경에서는 사용자가 제공한 자료와 접근이 허용된 프로젝트 기록만 사용하고 확인할 수 없는 상태는 미확인으로 표시한다. 완료·미해결을 구분하고 확인 시각을 밝힌다. 독립된 작업끼리 선을 잇지 않는다. 실시간 갱신을 암시하지 말고 갱신 요청마다 원본을 재확인해 새 경로에 저장한다.
3. 변환기 루트의 `cli.mjs`, `package.json`, `package-lock.json`, `src/`, `examples/`만 임시 폴더에 같은 구조로 복사해 그 사본에서 실행한다. 설치된 플러그인이나 스킬 폴더에는 결과를 쓰거나 패키지를 설치하지 않는다. Node.js, npm과 Chromium 계열 브라우저가 필요하다. 의존성이 없으면 `npm ci --ignore-scripts --no-audit --no-fund`를 사용한다. macOS 표준 Chrome은 자동으로 찾는다. 그 외에는 `CHROME_PATH`를 설정하거나 허용된 환경에서 `npx playwright-core install chromium`을 사용한다. 설치에 네트워크가 필요할 수 있으나 그림 변환은 로컬에서 한다.
4. 아래 명령에서 각 경로를 새 절대 경로로 바꾼다. 기존 결과를 덮어쓰지 않는다. 3배 크기의 PNG가 필요하면 `--png <output.png>`를 추가한다. 레이어 분리는 L3 `topology`를 따른다.

```sh
node cli.mjs <mode> <input.mmd> <config.json> <output.excalidraw> --svg <output.svg>
```

5. L1과 선택한 기능·모드의 검사를 마친 뒤 SVG와 편집 가능한 장면을 산출물 폴더에 함께 제공한다. 이미지 전용 요청이면 필수 장면은 임시 폴더에만 두고 요청한 이미지만 준다. 재생성용 원본을 요청받으면 `.mmd`와 `.json`도 보존한다. 변환에 실패하면 입력 오류, 배치 충돌, 미지원 문법·기능, 실행 환경 문제를 구분한다. 원인이 확인되고 원본의 의미를 유지할 수 있을 때만 해당 입력이나 설정을 수정해 새 경로에 재실행한다. 같은 오류가 다시 발생하고 해결 근거가 없다면 반복하지 않는다. 사용자 지정 유형에서 미지원 기능이 필요하거나 관계의 의미가 불명확하면 제약과 가능한 대안을 설명하고 확인받는다. 해결할 수 없는 경우 중단하고 이유와 실제 생성된 파일만 알린다.

## 채팅 미리보기와 소스 보호

- 미리보기는 변환기의 **원본 SVG만** 허용한다. 인라인 표시가 필요하면 호스트가 지원하는 원본 SVG 표시 기능을 사용한다. Aside에서는 `visualize` 스킬로 원본 전체를 그대로 넣거나 원본 바이트의 데이터 URI만 감싼다. 채팅 프레임에서 로컬 경로를 참조하지 않는다. 바깥 크기, 비례 확대·축소와 스크롤만 허용한다. 전달 파일과 동일한지, 좁거나 넓은 화면에서 읽히는지 확인한다.
- 검증하거나 담을 수 없으면 미리보기를 생략하고 요청한 원본 파일만 연결한다. HTML·CSS·JavaScript·수제 SVG·캔버스 등으로 요약본, 모바일 대체본 또는 별도 뷰어를 만들지 않는다.
- 그림 생성 중 번들 변환기를 수정하지 않는다. 비공개 코드를 산출물에 포함하거나 외부로 보내지 않는다. 사용자가 새 버전을 요청했을 때만 승인된 방식으로 원격본을 확인한다. Aside에서는 GitHub 스킬과 승인된 세션을, 플러그인 설치본에서는 해당 호스트의 플러그인 관리 기능을 사용한다. 갱신 시 `SKILL.md`, `references/` 전체와 변환기 파일을 같은 버전에서 가져오고, 분기 정렬·계층 경로·토폴로지 레이어·색상·방향 검사를 보존한다.
