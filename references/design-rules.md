# Diagram Design System 설계 지침

한 그림이 답할 질문을 정한 뒤 아래 표에서 **모드 하나**를 고른다. 같은 입력이라도 질문이 다르면 그림을 나눈다. 예를 들어 `Job`의 `buf`가 무엇을 가리키는지는 `structure`, `buf`가 몇 번째 바이트에 있는지는 `memory`로 그린다.

| 독자가 확인할 것 | 모드와 상세 규칙 | 적용할 L2 기능 |
| --- | --- | --- |
| 절차의 주 경로와 대안 | [flow](modes/flow.md) | [F1](features/nodes.md) · [F2](features/branches.md) · [F3](features/labels.md) · [F8](features/emphasis.md) |
| 관측 근거에서 대표 답과 기각·보류 대안으로 이어지는 판단 | [judgment](modes/judgment.md) | [F1](features/nodes.md) · [F2](features/branches.md) · [F3](features/labels.md) · [F8](features/emphasis.md) |
| 단계와 하위 그룹 안의 경로 | [hierarchy](modes/hierarchy.md) | [F1](features/nodes.md) · [F2](features/branches.md) · [F3](features/labels.md) |
| 누가 누구에게 어떤 순서로 메시지를 보내는가 | [sequence](modes/sequence.md) | [F3](features/labels.md) · [F4](features/participants.md) |
| 주체·자산·경계와 실제 연결, 그 위의 사건 | [topology](modes/topology.md) | [F1](features/nodes.md) · [F3](features/labels.md) · [F4](features/participants.md) · [F8](features/emphasis.md) |
| 어느 필드가 어떤 객체를 가리키는가 | [structure](modes/structure.md) | [F5](features/fields.md) · [F6](features/cells.md) |
| 구간의 길이와 동시 실행 | [timeline](modes/timeline.md) | [F6](features/cells.md) · [F7](features/scale.md) · [F8](features/emphasis.md) |
| 정형 유형에 맞지 않는 복합 개념·관계·비교·공간 배치 | [free](modes/free.md) | [F1](features/nodes.md) · [F3](features/labels.md) · [F8](features/emphasis.md) |
| 바이트 위치·크기·패딩 | [memory](modes/memory.md) | [F5](features/fields.md) · [F6](features/cells.md) · [F7](features/scale.md) |

**적용 순서:** [L1](common.md)은 항상 적용한다. [L2](#l2-기능별-공통-규칙)는 표에 연결된 기능을 조합한다. [L3](#l3-다이어그램별-규칙)는 선택한 모드의 입력 형식·제약·추가 검사만 정한다. F8이 있어도 강조가 필수인 것은 아니다. 하위 규칙은 상위 원칙을 취소하지 않는다. 지침은 작성자의 의미·구조·입력 판단을 위한 것이며 렌더링 알고리즘은 코드가 담당한다. 기존 모드로 표현하기 어려우면 free에서 필요한 관계와 배치를 설계한다. 그래도 보존할 수 없는 정보는 알린다.

**혼합 표현을 선택할 때:** 메시지의 시간 순서만 중요하면 sequence, 하나의 절차와 조건이 중심이면 flow/hierarchy, 실제 구성과 연결이 중심이면 topology를 우선한다. 여러 주체의 요청·응답과 **주체 내부에서 수행되는 단계·조건이 같은 질문을 답하는 데 모두 필수**인 경우, 기존 Free 모드에서 두 구조를 결합하는 후보를 검토하고 [F4 주체와 소속](features/participants.md)을 추가로 적용한다. 단순히 주체가 여러 명이거나 내부 구현이 존재한다는 이유로 결합하지 않는다. 별도 그림으로 나누는 편이 더 잘 읽히면 나눈다.

## L1 전체 공통 원칙

[모든 그림에 적용하는 원칙](common.md)

## L2 기능별 공통 규칙

- [F1 노드와 접점](features/nodes.md)
- [F2 분기 정렬](features/branches.md)
- [F3 연결선 라벨](features/labels.md)
- [F4 주체와 소속](features/participants.md)
- [F5 필드 선언](features/fields.md)
- [F6 데이터 셀과 제목](features/cells.md)
- [F7 비례 축](features/scale.md)
- [F8 강조 대상](features/emphasis.md)

## L3 다이어그램별 규칙

모드 문서의 `examples/`는 변환기 루트 기준이다. 앞의 선택표에 없는 기능이나 다른 모드의 설정을 가져다 쓰지 않는다.

선택표의 해당 모드 문서만 읽는다.
