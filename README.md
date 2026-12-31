# Diagram Design System

AI 에이전트가 복잡한 내용을 이해하기 쉬운 다이어그램으로 표현하기 위한 디자인 시스템이다.

핵심 설계는 **다이어그램의 의미와 표현 계층을 분리하는 것**이다.

- **의미:** 에이전트는 Mermaid를 중심으로 노드·관계·조건을 구조화하고, 필요한 의미 정보와 배치 제약을 JSON 설정으로 보완한다.
- **표현:** 변환기는 원본의 의미를 보존하면서 배치·접점·화살표 경로·스타일을 설계 규칙에 따라 결정론적으로 계산하고 검증한다. Excalidraw로 편집 가능한 장면과 SVG·PNG를 생성한다.

표현 방식을 개선해도 원본의 의미는 변경하지 않는다. 입력이 확정된 뒤에는 LLM을 호출하지 않는다.

## 설계 지침

다이어그램의 의미를 보존하면서 일관된 시각 표현을 유지하기 위해 세 계층의 규칙을 조합한다.

- [L1 전체 공통 원칙](references/common.md): 어떤 유형에서도 일관된 품질을 유지하도록 의미 보존·시각 표현·검증의 기준을 정한다.
- [L2 기능별 공통 규칙](references/design-rules.md#l2-기능별-공통-규칙): 여러 유형에서 쓰는 노드·분기·연결선 등의 규칙을 중복 없이 재사용한다.
- [L3 다이어그램별 규칙](references/design-rules.md#l3-다이어그램별-규칙): 유형 고유의 의미와 표현 방식을 보존하도록 입력 형식·제약·추가 검사를 정한다.

![L1 일관된 품질, L2 공통 규칙 재사용, L3 유형 고유의 표현과 구체적인 사례](docs/images/design-rule-layers.png)

*예: 순서도와 계층도는 조건 분기에 마름모를 쓰는 규칙을 공유한다. 시퀀스는 요청을 실선, 응답을 점선으로 구분하는 자체 규칙을 적용한다.*

[규칙 선택표](references/design-rules.md)에서 유형을 고르면 해당 L1·L2·L3 지침을 바로 확인할 수 있다.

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
| [순서도 (Flow)](references/modes/flow.md) | 작업 절차와 조건에 따른 분기 |
| [판단 근거도 (Judgment)](references/modes/judgment.md) | 관측 근거에서 대표 답과 기각·보류 대안으로 이어지는 판단 |
| [계층도 (Hierarchy)](references/modes/hierarchy.md) | 큰 단계와 하위 단계의 세부 흐름 |
| [시퀀스 (Sequence)](references/modes/sequence.md) | 주체 간 요청·응답의 시간순 관계 |
| [토폴로지 (Topology)](references/modes/topology.md) | 시스템 구성, 연결 관계와 사건 |
| [자료구조 (Structure)](references/modes/structure.md) | 객체·필드·참조 관계 |
| [타임라인 (Timeline)](references/modes/timeline.md) | 시간 구간과 동시 실행 |
| [메모리 (Memory)](references/modes/memory.md) | 바이트 위치·크기·패딩 |
| [자유형 (Free)](references/modes/free.md) | 정형 유형에 맞지 않는 개념과 관계 |
