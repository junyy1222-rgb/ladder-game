"""사다리타기 게임 - Flask 서버

실행 방법 (로컬):
    python app.py
    -> http://127.0.0.1:5000 접속

사다리는 서버에서 무작위로 생성되고, 각 참여자가 내려가는 경로(열 좌표 목록)를
계산해서 프론트엔드에 전달합니다. 프론트엔드는 이 경로를 애니메이션으로 보여줍니다.
"""

import random

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

MIN_PLAYERS = 2
MAX_PLAYERS = 12
ROWS = 14  # 가로줄을 놓을 행(층) 수


def build_ladder(columns: int, rows: int = ROWS) -> list[list[bool]]:
    """columns개의 세로줄에 대한 가로줄(rungs) 배치를 만든다.

    rungs[r][i] == True 이면 r번째 행에서 i번째 세로줄과 i+1번째 세로줄이 연결된다.
    같은 행에서 가로줄이 서로 붙어 있으면 경로가 꼬이므로 한 칸씩 건너뛰며 배치한다.
    """
    rungs: list[list[bool]] = []
    for _ in range(rows):
        row = [False] * (columns - 1)
        i = 0
        while i < columns - 1:
            if random.random() < 0.5:
                row[i] = True
                i += 2  # 바로 옆 가로줄과 겹치지 않도록 한 칸 건너뜀
            else:
                i += 1
        rungs.append(row)
    return rungs


def trace_path(rungs: list[list[bool]], start: int) -> list[int]:
    """start번째 세로줄 상단에서 출발했을 때 각 행마다 위치한 열 번호 목록을 반환한다.

    반환 리스트 길이는 len(rungs) + 1 이며, 첫 값은 start, 마지막 값은 도착 열이다.
    """
    pos = start
    path = [pos]
    for row in rungs:
        if pos < len(row) and row[pos]:      # 오른쪽으로 이동
            pos += 1
        elif pos > 0 and row[pos - 1]:       # 왼쪽으로 이동
            pos -= 1
        path.append(pos)
    return path


def _clean_list(values, fallback_prefix: str, count: int) -> list[str]:
    """빈 값은 기본 이름으로 채우고, 공백을 제거하며, 길이를 count에 맞춘다."""
    cleaned = []
    for i in range(count):
        raw = values[i] if i < len(values) else ""
        text = str(raw).strip()[:20]
        cleaned.append(text or f"{fallback_prefix}{i + 1}")
    return cleaned


@app.get("/")
def index():
    return render_template("index.html", min_players=MIN_PLAYERS, max_players=MAX_PLAYERS)


@app.post("/api/ladder")
def api_ladder():
    """참여자 이름과 결과 목록을 받아 사다리 구조와 각자의 경로를 반환한다.

    요청 예시:
        {"names": ["철수", "영희", "민수"], "results": ["1등", "2등", "3등"]}
    """
    data = request.get_json(silent=True) or {}
    names_in = data.get("names", [])
    results_in = data.get("results", [])

    if not isinstance(names_in, list) or not isinstance(results_in, list):
        return jsonify({"error": "names와 results는 배열이어야 합니다."}), 400

    count = len(names_in)
    if count < MIN_PLAYERS or count > MAX_PLAYERS:
        return jsonify({"error": f"참여자는 {MIN_PLAYERS}~{MAX_PLAYERS}명이어야 합니다."}), 400

    names = _clean_list(names_in, "참여자", count)
    if len(set(names)) != len(names):
        return jsonify({"error": "중복된 이름이 있습니다. 이름을 다르게 입력해 주세요."}), 400

    results = _clean_list(results_in, "결과", count)

    rungs = build_ladder(count)
    paths = [
        {"name": names[i], "start": i, "path": trace_path(rungs, i)}
        for i in range(count)
    ]

    # 도착 열(end)에 해당하는 결과 이름을 붙인다.
    final = []
    for p in paths:
        end = p["path"][-1]
        final.append({"name": p["name"], "result": results[end]})

    return jsonify({
        "rows": ROWS,
        "columns": count,
        "rungs": rungs,
        "paths": paths,
        "results": results,
        "final": final,
    })


if __name__ == "__main__":
    app.run(debug=True)
