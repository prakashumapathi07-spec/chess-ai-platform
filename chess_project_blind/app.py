from flask import Flask, render_template, request, jsonify
import Engine
import AI
import threading

app = Flask(__name__)

# ── Game state ──────────────────────────────────────────────────
game         = Engine.ChessState()
move_history = []
difficulty_white = 1200   # used when white is AI
difficulty_black = 1200   # used when black is AI
game_mode    = "human_vs_ai"   # human_vs_ai | ai_vs_ai | human_vs_human
ai_vs_ai_running = False
ai_thread    = None


def reset_game():
    global game, move_history, ai_vs_ai_running
    ai_vs_ai_running = False
    game         = Engine.ChessState()
    move_history = []


# ── Routes ──────────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/board")
def board():
    legal = game.get_legal_moves()
    return jsonify({
        "board":        game.board,
        "moves":        move_history,
        "white_rating": AI.white_player.get_rating(),
        "black_rating": AI.black_player.get_rating(),
        "checkmate":    game.checkmate,
        "stalemate":    game.stalemate,
        "white_turn":   game.white_turn,
        "eval":         _eval_score(),
        "game_mode":    game_mode,
    })


@app.route("/move", methods=["POST"])
def move():
    """Human move endpoint — only used in human_vs_ai or human_vs_human."""
    global move_history

    if game.checkmate or game.stalemate:
        return _board_json(was_capture=False)

    data  = request.json
    start = tuple(data["start"])
    end   = tuple(data["end"])

    move_obj    = Engine.Move(start, end, game.board)
    valid_moves = game.get_legal_moves()
    was_capture = False

    if move_obj not in valid_moves:
        # Invalid move — just return current state
        return _board_json(was_capture=False)

    # ── Make the human move ──────────────────────────────────────
    was_capture = game.board[end[0]][end[1]] != "--"
    game.make_move(move_obj)
    move_history.append(move_obj.get_notation())
    game.get_legal_moves()   # refresh checkmate/stalemate flags

    if game.checkmate or game.stalemate:
        return _board_json(was_capture=was_capture)

    # ── AI responds (only in human_vs_ai, black's turn) ──────────
    if game_mode == "human_vs_ai" and not game.white_turn:
        ai_valid = game.get_legal_moves()
        if ai_valid:
            ai_move = AI.pick_best_move(game, ai_valid, difficulty_black)
            if ai_move:
                was_capture = was_capture or (game.board[ai_move.end_row][ai_move.end_col] != "--")
                game.make_move(ai_move)
                move_history.append(ai_move.get_notation())
                game.get_legal_moves()   # refresh flags after AI move

    return _board_json(was_capture=was_capture)


@app.route("/ai_move", methods=["POST"])
def ai_move_route():
    """Trigger a single AI move — used by AI vs AI mode from JS polling."""
    global move_history

    if game.checkmate or game.stalemate:
        return _board_json(was_capture=False)

    valid_moves = game.get_legal_moves()
    if not valid_moves:
        return _board_json(was_capture=False)

    rating = difficulty_white if game.white_turn else difficulty_black
    ai_move = AI.pick_best_move(game, valid_moves, rating)

    was_capture = False
    if ai_move:
        was_capture = game.board[ai_move.end_row][ai_move.end_col] != "--"
        game.make_move(ai_move)
        move_history.append(ai_move.get_notation())
        game.get_legal_moves()

    return _board_json(was_capture=was_capture)


@app.route("/undo", methods=["POST"])
def undo():
    global move_history
    steps = 2 if game_mode == "human_vs_ai" else 1
    for _ in range(steps):
        if len(game.move_history) > 0:
            game.undo_move()
            if move_history:
                move_history.pop()
    game.checkmate = False
    game.stalemate = False
    return jsonify({"board": game.board, "moves": move_history,
                    "checkmate": False, "stalemate": False})


@app.route("/newgame", methods=["POST"])
def new_game():
    global ai_vs_ai_running
    ai_vs_ai_running = False
    reset_game()
    return jsonify({"board": game.board, "moves": [],
                    "checkmate": False, "stalemate": False, "game_mode": game_mode})


@app.route("/set_mode", methods=["POST"])
def set_mode():
    global game_mode, ai_vs_ai_running
    ai_vs_ai_running = False
    game_mode = request.json.get("mode", "human_vs_ai")
    reset_game()
    return jsonify({"status": "ok", "game_mode": game_mode,
                    "board": game.board, "moves": []})


@app.route("/difficulty", methods=["POST"])
def set_difficulty():
    global difficulty_white, difficulty_black
    data = request.json
    side = data.get("side", "black")   # "white", "black", or "both"
    level = int(data.get("level", 1200))
    if side in ("white", "both"):
        difficulty_white = level
    if side in ("black", "both"):
        difficulty_black = level
    return jsonify({"status": "ok"})


# ── Helpers ─────────────────────────────────────────────────────

def _eval_score():
    piece_vals = {"Q": 9, "R": 5, "B": 3, "N": 3, "p": 1, "K": 0}
    score = 0
    for row in game.board:
        for sq in row:
            if sq != "--":
                val = piece_vals.get(sq[1], 0)
                score += val if sq[0] == "w" else -val
    return round(score, 2)


def _board_json(was_capture=False):
    return jsonify({
        "board":        game.board,
        "moves":        move_history,
        "checkmate":    game.checkmate,
        "stalemate":    game.stalemate,
        "white_turn":   game.white_turn,
        "eval":         _eval_score(),
        "was_capture":  was_capture,
        "white_rating": AI.white_player.get_rating(),
        "black_rating": AI.black_player.get_rating(),
        "game_mode":    game_mode,
    })


if __name__ == "__main__":
    app.run(debug=True)
