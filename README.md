# stat_studio

메인 화면은 `index.html`이며, 로컬 AI를 사용하려면 `start_lpa.cmd`를 실행합니다. Python 3가 필요합니다. 실행 스크립트는 `local_ai_server.py`를 통해 `index.html`을 제공합니다.

## 분석 오류 처리

LPA는 선택한 분석 변수 모두에 유효한 숫자가 있는 행만 사용합니다. 데이터에서 결측행을 다시 포함해도 분석에서는 해당 행을 제외하며, 완료 메시지에 분석 표본 수와 제외 수를 표시합니다. 자동 제외도 같은 기준을 사용하므로 `NA`, `N/A` 같은 비수치 값이 분석에 들어가지 않습니다. 선택하지 않은 열의 결측치는 분석 표본에서 제외할 이유가 되지 않습니다.

`renderGeneralCovarianceBICReport is not defined`는 결과 해설 함수 누락 오류입니다. 최신 `index.html`로 다시 열거나 웹 페이지를 강력 새로고침하세요. 결과 표시 오류는 계산 실패와 구분하여 안내하고 완료된 모형 결과를 유지합니다. 회귀 확인은 `node tests/analysis-results-browser.cjs`로 실행합니다(Chrome 필요, 실제 EM과 결과 DOM 검사, 외부 Chart 라이브러리는 대체).

앱 수정 후 `python tools/build_launcher_download.py`를 실행하여 내장 다운로드와 `LPA_local_AI.zip`도 함께 갱신하세요.

## CSV 한글 인코딩

CSV 파일은 기본적으로 UTF-8, CP949/EUC-KR, UTF-16을 자동 감지합니다. 한글이 깨져 보이면 데이터 입력의 **CSV 한글 깨짐 · 인코딩 수정**을 열고 인코딩을 선택한 뒤 **선택한 인코딩으로 다시 불러오기**를 누르세요. 원본 CSV를 다시 읽으므로 묶음 변수와 분석 변수 선택은 초기화됩니다. 다른 데이터를 불러오거나 프로젝트를 열면 이전 CSV의 재불러오기는 비활성화됩니다.

**현재 데이터 UTF-8 CSV 저장**은 한글 엑셀 호환용 BOM을 포함하며 현재 데이터와 묶음 열을 저장합니다. 묶음·분석 선택 정보는 기존 `.xlsx` 저장을 사용하세요. 이미 깨진 문자로 저장된 파일은 올바른 원본이 필요합니다. 자동 감지는 추정이므로 표에서 한글을 확인하세요.

인코딩 회귀 확인: `node tests/test_csv_encoding.cjs temp/xlsx-0.20.3.full.min.cjs` (앱과 같은 SheetJS 0.20.3 로컬 파일 경로 지정).

## GitHub Pages 자동 배포

1. GitHub에 **`shoutjoy/stat_studio`** 저장소를 사용합니다. 기본 Pages 주소의 `/stat_studio/` 경로는 저장소 이름으로 결정됩니다.
2. 이 폴더의 파일을 저장소에 업로드합니다. `.github/workflows/deploy-pages.yml`, `tools/build_launcher_download.py`, 로컬 실행기 파일, `sub_da` 폴더도 포함해야 합니다.
3. 저장소의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정합니다.
4. 기본 브랜치(보통 `main`)에 푸시하면 자동 배포됩니다. 처음 업로드한 후 Pages를 설정했다면 **Actions → Deploy LPA to GitHub Pages → Run workflow**로 실행할 수 있습니다.

배포 주소: `https://shoutjoy.github.io/stat_studio/`

다른 이름의 저장소를 사용하면 주소도 `https://<GitHub계정>.github.io/<저장소명>/`이 됩니다. 계정 루트 사이트 저장소에서 배포하면 루트 경로를 사용합니다. 워크플로우만으로 프로젝트 Pages의 저장소 경로를 `/lpa/`로 바꿀 수는 없습니다.

워크플로우는 로컬 실행기 ZIP을 재생성한 뒤 메인 화면, `sub_da/lpa_studio.html`, 다운로드 ZIP만 게시합니다. `temp`, 테스트 및 작업 파일은 사이트에 포함하지 않습니다. `sub_lpa` 화면은 현재 페이지 기준 상대 경로를 사용하므로 `/stat_studio/`에서도 열립니다.

GitHub Pages는 정적 웹 호스팅입니다. Python 로컬 AI 중계 서버는 웹에 배포되지 않으며, 로컬 AI 사용 시 웹 화면에서 실행기 ZIP을 내려받아 압축을 풀고 `start_lpa.cmd`를 실행합니다. 자세한 연결 방법은 [AI_SETUP.md](AI_SETUP.md)를 참고하세요.

## sub_lpa 프로젝트 데이터 가져오기

메인 화면의 `sub_lpa`를 열고 **데이터 수집 · 설정 → 프로젝트에서 데이터 가져오기**에서 저장된 프로젝트를 선택합니다. 메인 앱에서 프로젝트를 저장한 뒤에는 **목록 새로고침**을 누르세요. 데이터(항목묶음 열 포함)와 선택 변수를 가져오며, 현재 데이터는 교체됩니다. 원본 프로젝트와 공유 AI 설정은 변경하지 않습니다. 분석 결과는 sub_lpa에서 다시 계산합니다.

다른 브라우저·PC·주소에 저장된 프로젝트는 메인 앱에서 `.lpa`로 내보내고 **.lpa 파일에서 가져오기**를 사용하세요.
