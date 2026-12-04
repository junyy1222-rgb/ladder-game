# 🪜 사다리타기 게임

Flask 기반 웹 사다리타기 게임입니다. 참여자 인원수와 이름, 결과를 입력하면 사다리가 만들어지고
각자의 경로가 애니메이션으로 그려집니다. 최종 결과는 팝업창, 팡파레 사운드, 색종이 효과로 발표됩니다.

## 주요 기능

- 참여자 인원수 입력 (2~12명)
- 참여자 이름 및 결과(당첨 내용) 입력
- 무작위 사다리 생성 및 경로 애니메이션
- 최종 결과 팝업창
- 팡파레 사운드 (Web Audio API로 합성, 외부 파일 불필요)
- 색종이 효과 (Canvas)

## 프로젝트 구조

```
ladder-game/
├── app.py                 # Flask 서버 및 사다리 생성/경로 계산 로직
├── requirements.txt       # 의존성 (flask)
├── templates/
│   └── index.html         # 메인 화면
├── static/
│   ├── style.css          # 스타일
│   └── script.js          # 프론트엔드 로직 (SVG 사다리, 사운드, 색종이)
├── README.md
└── 사다리타기_설명서.md    # 구현 설명 문서
```

## 로컬 실행 방법 (VS Code)

1. 프로젝트 폴더를 VS Code로 엽니다.
2. 터미널을 열고 가상환경을 만든 뒤 의존성을 설치합니다.

   ```bash
   python -m venv .venv
   .venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   ```

3. 서버를 실행합니다.

   ```bash
   python app.py
   ```

4. 브라우저에서 <http://127.0.0.1:5000> 에 접속합니다.

> 또는 Flask CLI로 실행할 수 있습니다.
> `set FLASK_APP=app.py` 후 `flask run` (macOS/Linux: `export FLASK_APP=app.py`)

## 사용 방법

1. 참여자 인원수를 입력하고 **이름 입력칸 만들기**를 누릅니다.
2. 참여자 이름과 결과를 입력합니다. (결과를 비우면 `결과1`, `결과2`...로 채워집니다.)
3. **사다리 타기 시작!**을 누르면 사다리가 그려지고 경로가 내려갑니다.
4. 모든 경로가 끝나면 최종 결과 팝업, 팡파레, 색종이 효과가 나타납니다.

## 배포

- GitHub 저장소에 코드를 올리고, Vercel에서 해당 저장소를 Import하면 Flask 앱이 자동으로 배포됩니다.
- Vercel은 루트의 `app.py`에 있는 `app` 객체를 Flask 앱으로 인식합니다.

## 라이선스

개인 학습 및 자유 사용 목적의 예제 프로젝트입니다.
