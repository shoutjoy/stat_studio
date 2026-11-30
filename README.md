# stat_studio

메인 화면은 `index.html`이며, 로컬 AI를 사용하려면 `start_lpa.cmd`를 실행합니다. Python 3가 필요합니다. 실행 스크립트는 `local_ai_server.py`를 통해 `index.html`을 제공합니다.

## GitHub Pages 자동 배포

1. GitHub에 **`shoutjoy/stat_studio`** 저장소를 사용합니다. 기본 Pages 주소의 `/stat_studio/` 경로는 저장소 이름으로 결정됩니다.
2. 이 폴더의 파일을 저장소에 업로드합니다. `.github/workflows/deploy-pages.yml`, `tools/build_launcher_download.py`, 로컬 실행기 파일, `sub_da` 폴더도 포함해야 합니다.
3. 저장소의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정합니다.
4. 기본 브랜치(보통 `main`)에 푸시하면 자동 배포됩니다. 처음 업로드한 후 Pages를 설정했다면 **Actions → Deploy LPA to GitHub Pages → Run workflow**로 실행할 수 있습니다.

배포 주소: `https://shoutjoy.github.io/stat_studio/`

다른 이름의 저장소를 사용하면 주소도 `https://<GitHub계정>.github.io/<저장소명>/`이 됩니다. 계정 루트 사이트 저장소에서 배포하면 루트 경로를 사용합니다. 워크플로우만으로 프로젝트 Pages의 저장소 경로를 `/lpa/`로 바꿀 수는 없습니다.

워크플로우는 로컬 실행기 ZIP을 재생성한 뒤 메인 화면, `sub_da/lpa_studio.html`, 다운로드 ZIP만 게시합니다. `temp`, 테스트 및 작업 파일은 사이트에 포함하지 않습니다. `sub_lpa` 화면은 현재 페이지 기준 상대 경로를 사용하므로 `/stat_studio/`에서도 열립니다.

GitHub Pages는 정적 웹 호스팅입니다. Python 로컬 AI 중계 서버는 웹에 배포되지 않으며, 로컬 AI 사용 시 웹 화면에서 실행기 ZIP을 내려받아 압축을 풀고 `start_lpa.cmd`를 실행합니다. 자세한 연결 방법은 [AI_SETUP.md](AI_SETUP.md)를 참고하세요.
