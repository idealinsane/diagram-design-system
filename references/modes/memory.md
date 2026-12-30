# memory

적용할 공통 원칙과 기능별 규칙은 [선택표](../design-rules.md)를 따른다.

`examples/job.mmd`와 `examples/memory.json`을 참조한다. 클래스가 여럿이면 `target`에 하나의 ID를 지정한다. `abi.size`는 전체 바이트 수, `abi.fields`는 모든 필드를 선언 순서대로 기록한 `{name,off,size}` 배열이다. `off`는 시작 바이트 위치, `size`는 바이트 수다. C 타입만으로 배치를 추정하지 않는다. 예제는 Apple arm64에서 Clang 기본 정렬로 확인한 값이다. 다른 환경은 해당 빌드의 `sizeof`, `offsetof` 등으로 확인한다.

앞·중간·끝의 빈 바이트는 점선 패딩이다. `padding_label` 기본값은 `패딩`이다. `+size`는 객체의 마지막 바이트 다음 위치다. 예를 들어 16바이트 객체의 끝 경계는 `+16`이다. 촘촘한 보조 눈금을 생략해도 필드 경계는 유지한다. 선택 사항 `abi.align`은 전체 크기가 만족해야 할 정렬 조건이다. `platform`과 `abi.align`은 자동으로 캡션이 되지 않는다. 범위를 벗어나거나 겹치는 필드, 비트 필드와 공용체는 지원하지 않는다.
