# ♛ Chess AI — Chess.com-Style Web Interface

A fully functional chess game with an AI opponent, featuring a sleek dark luxury UI inspired by Chess.com.

## Features

- **Chess.com-style dark board** with gold accents and refined typography
- **4 difficulty levels** — Beginner (800) to Grandmaster (2400)
- **Live evaluation bar** showing material balance
- **Move history panel** with colour-coded entries
- **Drag & drop + click-to-move** piece interaction
- **Move hints** — click a piece to see legal move dots
- **Last-move highlighting** — always know what the AI just played
- **Captured pieces** display below each player
- **Flip board** button
- **Undo** — take back your last move + AI response
- **Thinking overlay** — animated dots while AI calculates
- **Game-over modal** — checkmate and stalemate detection
- **Sound effects** — separate capture and move sounds
- **Responsive layout** — works on all screen sizes

## Setup

### 1. Install dependencies

```bash
pip install flask
```

### 2. Add piece images

Place your chess piece PNG images inside `static/pieces/`. Files should be named:

```
wK.png  wQ.png  wR.png  wB.png  wN.png  wp.png
bK.png  bQ.png  bR.png  bB.png  bN.png  bp.png
```

You can download free piece sets from [Lichess](https://github.com/lichess-org/lila/tree/master/public/piece).

### 3. Run the server

```bash
python app.py
```

Then open your browser at: **http://localhost:5000**

## Project Structure

```
chess_project/
├── app.py              ← Flask server (routes + game logic bridge)
├── Engine.py           ← Chess engine (move generation, rules)
├── AI.py               ← Alpha-beta minimax AI
├── Rating.py           ← ELO rating system
├── templates/
│   └── index.html      ← Main HTML page
└── static/
    ├── style.css        ← Chess.com-style CSS
    ├── script.js        ← Board rendering & interactions
    ├── move.mp3         ← Move sound
    ├── capture.mp3      ← Capture sound
    └── pieces/          ← Piece PNG images (add your own)
        ├── wK.png ...
        └── bp.png ...
```

## Controls

| Action | How |
|--------|-----|
| Move piece | Drag & drop OR click piece → click target |
| Undo | Click **Undo Move** button |
| New game | Click **New Game** button |
| Flip board | Click **Flip Board** button |
| Change difficulty | Click any difficulty button in the left panel |
