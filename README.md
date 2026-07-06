# Desert Blaster

Kenney **Desert Shooter Pack**(CC0) 에셋으로 만든 브라우저 기반 2D 웨이브 서바이벌 런앤건 슈터.
순수 JavaScript + Canvas 2D 구현 (외부 라이브러리 없음).

## 빠른 시작

```bash
cd desert-blaster
python3 -m http.server 8000
```

브라우저에서 `http://localhost:8000` 접속. (`index.html` 더블클릭으로도 동작)

## 게임 플레이

### 조작
| 입력 | 동작 |
|---|---|
| A / D (← →) | 이동 |
| Space / W / ↑ | 점프 |
| S + 점프 | 플랫폼 아래로 내려가기 |
| 마우스 | 조준 |
| 클릭 (홀드) | 사격 (자동화기는 홀드) |
| P / Esc | 일시정지 |
| M | 음소거 |

### 규칙
- 웨이브마다 적이 몰려온다. 전부 처치하면 다음 웨이브 — 끝없이 이어지는 서바이벌.
- **적**: 애벌레(지상), 병아리(점프), 나방(비행), 브루트(탱커, 처치 시 무기 상자 확정 드롭).
- **무기**: 기본 피스톨(무한) → 상자에서 SMG / 샷건 / 라이플(관통) / 레이건 획득. 탄약 소진 시 피스톨로 복귀.
- **상자**: 웨이브 클리어 시, 그리고 브루트 처치 시 하늘에서 떨어진다. 메디킷(HP+2)도 가끔 드롭.
- **파워업** (웨이브 3부터 적 처치 시 드롭, 12초 지속, HUD에 남은 시간 표시):
  - **POWER** (금색 총알): 총알 데미지 2배 + 관통 +1, 굵은 탄환
  - **RAPID** (탄창): 발사 속도 ~2배, 모든 무기 자동연사화
- **콤보**: 2초 안에 연속 처치하면 점수 배율 최대 x8.
- 시작 HP 6, 접촉 피해. 최고 점수는 localStorage에 저장.
- 타이틀에서 A/D로 캐릭터 4종(여우/곰/쥐/토끼) 선택.

### 디버그 URL 파라미터
- `?demo` — 봇이 자동 플레이하는 데모 모드
- `?autostart` — 타이틀 건너뛰고 바로 시작
- `&sim=N` — 로드 직후 N 프레임(1/60초)을 즉시 시뮬레이션 (스크린샷 테스트용)

## 구조

```
desert-blaster/
├── index.html      # 캔버스 + 스타일
├── game.js         # 게임 전체 (에셋 로더, 물리, AI, 웨이브, 렌더링, HUD)
└── assets/
    ├── players.png / enemies.png / weapons.png   # 24px 스프라이트 시트
    ├── tiles.png / interface.png                 # 16px 타일·UI·스프라이트 폰트
    └── sounds/*.m4a                              # 효과음 (ogg → m4a 변환, Safari 호환)
```

- 논리 해상도 480×270을 2배 스케일링(960×540), `image-rendering: pixelated`.
- HUD 텍스트는 interface 시트의 스프라이트 폰트로 렌더링.
- 원본 에셋: `../kenney_desert-shooter-pack_1.0/` (CC0 — https://kenney.nl)
