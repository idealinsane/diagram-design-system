# Diagram Design System

AI 에이전트가 복잡한 내용을 이해하기 쉬운 다이어그램으로 표현하기 위한 디자인 시스템이다.

에이전트는 설계 지침에 따라 Mermaid 문법과 JSON 설정으로 다이어그램의 구조를 표현한다. 변환기는 이를 바탕으로 배치와 연결선을 계산·검증하고, Excalidraw를 이용해 편집 가능한 장면과 SVG·PNG를 생성한다. 변환 과정에서 LLM을 호출하지 않는다.

## 설계 지침

다이어그램의 의미를 보존하면서 일관된 시각 표현을 유지하기 위해 세 계층의 규칙을 조합한다.

- [L1 전체 공통 원칙](references/design-rules.md#l1-전체-공통-원칙): 의미 보존, 일관된 표현, 자동 배치와 검증을 모든 다이어그램에 적용한다.
- [L2 기능별 공통 규칙](references/design-rules.md#l2-기능별-공통-규칙): 노드, 분기, 연결선, 강조 등 필요한 기능의 규칙을 조합한다.
- [L3 다이어그램별 규칙](references/design-rules.md#l3-다이어그램별-규칙): 선택한 유형의 고유한 표현 방식과 제약을 적용한다.

![L1 공통 원칙을 바탕으로 L2 기능별 규칙을 조합하는 L3 계층도와 순서도 예시](docs/images/design-rule-layers.png)

*L1은 모든 유형에 적용한다. 계층도와 순서도는 L2의 노드·분기·라벨 규칙을 공유하며, 순서도에는 강조 규칙도 적용할 수 있다.*

## 사용 방법

### Claude Code

```sh
claude plugin install diagram-design-system --marketplace https://github.com/idealinsane/diagram-design-system.git
```

새 세션에서 `/diagram-design-system:draw 도서관 예약 과정을 순서도로 그려 줘`처럼 요청한다.

업데이트:

```sh
claude plugin marketplace update idealinsane-diagrams && claude plugin update diagram-design-system@idealinsane-diagrams
```

업데이트 후 새 세션을 시작하거나 `/reload-plugins`를 실행한다.

### Codex

```sh
codex plugin marketplace add https://github.com/idealinsane/diagram-design-system.git --ref main
codex plugin add diagram-design-system@idealinsane-diagrams
```

새 세션에서 `diagram-design-system:draw` 스킬을 선택하거나 “Diagram Design System으로 도서관 예약 과정을 순서도로 그려 줘”라고 요청한다.

업데이트:

```sh
codex plugin marketplace upgrade idealinsane-diagrams
```

업데이트 후 새 세션을 시작한다.

### 기타 에이전트

에이전트에게 저장소의 [SKILL.md](SKILL.md)를 읽고 다이어그램을 생성하도록 요청한다.

## 지원하는 다이어그램

| 유형 | 용도 |
| --- | --- |
| [순서도 (Flow)](references/design-rules.md#flow) | 작업 절차와 조건에 따른 분기 |
| [계층도 (Hierarchy)](references/design-rules.md#hierarchy) | 큰 단계와 하위 단계의 세부 흐름 |
| [시퀀스 (Sequence)](references/design-rules.md#sequence) | 주체 간 요청·응답의 시간순 관계 |
| [토폴로지 (Topology)](references/design-rules.md#topology) | 시스템 구성, 연결 관계와 사건 |
| [자료구조 (Structure)](references/design-rules.md#structure) | 객체·필드·참조 관계 |
| [타임라인 (Timeline)](references/design-rules.md#timeline) | 시간 구간과 동시 실행 |
| [메모리 (Memory)](references/design-rules.md#memory) | 바이트 위치·크기·패딩 |
| [자유형 (Free)](references/design-rules.md#free) | 정형 유형에 맞지 않는 개념과 관계 |
