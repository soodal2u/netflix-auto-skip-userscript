# Netflix Tampermonkey Auto Skip

넷플릭스에서 아래 두 버튼만 자동으로 눌러 주는 탬퍼몽키 스크립트입니다.

- `data-uia="player-skip-intro"` : 오프닝 건너뛰기
- `data-uia="next-episode-seamless-button"` : 다음 화

## 바로 설치

[Tampermonkey에 바로 설치](https://raw.githubusercontent.com/soodal2u/netflix-auto-skip-userscript/main/netflix-auto-skip.user.js)

위 링크를 브라우저에서 열면 탬퍼몽키가 설치 화면을 바로 띄울 수 있습니다. 설치 후에는 `@updateURL` / `@downloadURL` 기준으로 업데이트를 받을 수 있습니다.

## 파일

- `netflix-auto-skip.user.js`
- `netflix-auto-skip.meta.js`

## 설치 방법

1. 탬퍼몽키를 설치합니다.
2. 가장 쉬운 방법은 위 `Tampermonkey에 바로 설치` 링크를 누르는 것입니다.
3. 수동 설치가 필요하면 `netflix-auto-skip.user.js` 파일 내용을 새 사용자 스크립트에 붙여 넣습니다.
4. 저장 후 넷플릭스 영상 재생 페이지에서 사용합니다.

## ON / OFF 방법

탬퍼몽키 확장 아이콘을 누른 뒤 이 스크립트의 메뉴에서 아래 항목을 사용하면 됩니다.

- `Netflix 자동 스킵 켜기`
- `Netflix 자동 스킵 끄기`
- `현재 상태 확인`

상태는 저장되므로 새로고침 후에도 유지됩니다.

## 업데이트

GitHub에 새 버전이 올라오고 `@version` 값이 증가하면 탬퍼몽키가 `netflix-auto-skip.meta.js`를 기준으로 업데이트를 확인하고 `netflix-auto-skip.user.js`를 다시 받습니다.

## 참고

현재 스크립트는 넷플릭스 `watch` 페이지에서만 동작하고, 위 두 버튼에만 반응합니다. 넷플릭스 UI가 바뀌면 `data-uia` 값 기준으로 다시 조정하면 됩니다.
