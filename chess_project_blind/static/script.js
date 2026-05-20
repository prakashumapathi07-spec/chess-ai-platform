/* ============================================================
   CHESS AI — script.js
   Features: Human vs AI, AI vs AI, Human vs Human,
             BLIND CHESS MODE (type moves in notation)
   ============================================================ */

// ── State ────────────────────────────────────────────────────────
let boardState   = [];
let selectedSq   = null;
let legalTargets = [];
let lastMove     = null;
let flipped      = false;
let gameOver     = false;
let gameMode     = "human_vs_ai";
let aiVsAiTimer  = null;
let dragSrc      = null;
let blindMode    = false;       // ← BLIND MODE flag
let whiteTurn    = true;        // track whose turn it is

const moveSound    = new Audio("/static/move.mp3");
const captureSound = new Audio("/static/capture.mp3");
moveSound.volume    = 0.55;
captureSound.volume = 0.70;

const pieceSymbols = {
  wK:"♔",wQ:"♕",wR:"♖",wB:"♗",wN:"♘",wp:"♙",
  bK:"♚",bQ:"♛",bR:"♜",bB:"♝",bN:"♞",bp:"♟"
};

// Notation helpers
const FILES = {a:0,b:1,c:2,d:3,e:4,f:5,g:6,h:7};
const RANKS = {"1":7,"2":6,"3":5,"4":4,"5":3,"6":2,"7":1,"8":0};
const FILE_NAMES = ["a","b","c","d","e","f","g","h"];
const RANK_NAMES = ["8","7","6","5","4","3","2","1"];

// ── DOM refs ─────────────────────────────────────────────────────
const boardDiv        = document.getElementById("board");
const movesDiv        = document.getElementById("moves");
const evalFill        = document.getElementById("evalFill");
const evalScoreEl     = document.getElementById("evalScore");
const thinkOverlay    = document.getElementById("thinkingOverlay");
const modalOverlay    = document.getElementById("modalOverlay");
const modalIcon       = document.getElementById("modalIcon");
const modalTitle      = document.getElementById("modalTitle");
const modalSub        = document.getElementById("modalSubtitle");
const moveCounterEl   = document.getElementById("moveCounter");
const statusTextEl    = document.getElementById("statusText");
const statusDotEl     = document.querySelector(".status-dot");
const whiteEloEl      = document.getElementById("white-elo");
const blackEloEl      = document.getElementById("black-elo");
const navRatingEl     = document.getElementById("nav-rating-val");
const boardContainer  = document.getElementById("boardContainer");
const modeLabel       = document.getElementById("modeLabel");

// Blind mode DOM
const blindToggleBtn  = document.getElementById("blindToggle");
const blindIcon       = document.getElementById("blindIcon");
const blindLabel      = document.getElementById("blindLabel");
const blindBanner     = document.getElementById("blindBanner");
const blindOverlay    = document.getElementById("blindOverlay");
const blindInputBar   = document.getElementById("blindInputBar");
const blindMoveInput  = document.getElementById("blindMoveInput");
const blindFeedback   = document.getElementById("blindFeedback");
const blindHelpCard   = document.getElementById("blindHelpCard");
const blindLogCard    = document.getElementById("blindLogCard");
const blindLog        = document.getElementById("blindLog");
const blindTurnEl     = document.getElementById("blindTurnIndicator");
const legendCard      = document.getElementById("legendCard");

// Move thinking overlay inside board container
boardContainer.style.position = "relative";
boardContainer.appendChild(thinkOverlay);

// ── Boot ─────────────────────────────────────────────────────────
loadBoard();

function loadBoard() {
  fetch("/board").then(r => r.json()).then(data => applyData(data, undefined));
}

// ── Apply server response ─────────────────────────────────────────
function applyData(data, wasCapture) {
  boardState = data.board;
  whiteTurn  = data.white_turn !== undefined ? data.white_turn : true;
  drawBoard();
  updateMoves(data.moves || []);
  updateEval(data.eval || 0);
  updateCaptured(data.board);
  updateElos(data);
  stopThinking();
  updateBlindTurnIndicator();

  if (data.checkmate) {
    gameOver = true;
    stopAiVsAi();
    const winner = data.white_turn ? "Black wins!" : "White wins!";
    showModal("♛", "Checkmate!", winner);
    setStatus("Game over — " + winner, "ok");
    blindLog && addBlindLog(`♛ CHECKMATE! ${winner}`, "system");
    return;
  }
  if (data.stalemate) {
    gameOver = true;
    stopAiVsAi();
    showModal("🤝", "Draw!", "The game ends in stalemate.");
    setStatus("Game over — Draw!", "ok");
    blindLog && addBlindLog("🤝 STALEMATE! Game is a draw.", "system");
    return;
  }

  if (wasCapture !== undefined) {
    (wasCapture ? captureSound : moveSound).play().catch(() => {});
  }

  if (gameMode === "ai_vs_ai") {
    setStatus((data.white_turn ? "White" : "Black") + " AI thinking…", "thinking");
  } else if (gameMode === "human_vs_human") {
    setStatus((data.white_turn ? "⬜ White" : "⬛ Black") + "'s turn", "ok");
  } else {
    setStatus(blindMode ? "Type your move below ↓" : "Your turn", "ok");
  }

  // Re-focus blind input after each move
  if (blindMode && !gameOver) {
    setTimeout(() => blindMoveInput && blindMoveInput.focus(), 100);
  }
}

// ── Draw board ────────────────────────────────────────────────────
function drawBoard() {
  boardDiv.innerHTML = "";
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const dr = flipped ? 7 - r : r;
      const dc = flipped ? 7 - c : c;

      const sq = document.createElement("div");
      sq.classList.add("square", (dr + dc) % 2 === 0 ? "sq-light" : "sq-dark");
      sq.dataset.row = dr;
      sq.dataset.col = dc;

      if (lastMove) {
        if (dr === lastMove.from[0] && dc === lastMove.from[1]) sq.classList.add("last-from");
        if (dr === lastMove.to[0]   && dc === lastMove.to[1])   sq.classList.add("last-to");
      }
      if (selectedSq && selectedSq[0] === dr && selectedSq[1] === dc)
        sq.classList.add("selected");

      const isHint = legalTargets.some(t => t[0] === dr && t[1] === dc);
      if (isHint)
        sq.classList.add(boardState[dr][dc] !== "--" ? "hint-capture" : "hint-dot");

      const piece = boardState[dr][dc];
      if (piece !== "--") {
        const img = document.createElement("img");
        img.src = `/static/pieces/${piece}.png`;
        img.draggable = !blindMode;   // disable drag in blind mode
        img.dataset.row = dr;
        img.dataset.col = dc;
        if (!blindMode) img.ondragstart = onDragStart;
        sq.appendChild(img);
      }

      if (!blindMode) {
        sq.onclick    = onSquareClick;
        sq.ondragover = e => e.preventDefault();
        sq.ondrop     = onDrop;
      }
      boardDiv.appendChild(sq);
    }
  }
}

// ── Click (normal mode) ───────────────────────────────────────────
function onSquareClick() {
  if (gameOver || gameMode === "ai_vs_ai" || blindMode) return;
  const row = +this.dataset.row;
  const col = +this.dataset.col;

  if (selectedSq) {
    const isTarget = legalTargets.some(t => t[0] === row && t[1] === col);
    if (isTarget) {
      doHumanMove(selectedSq, [row, col]);
      selectedSq = null; legalTargets = [];
      return;
    }
    selectedSq = null; legalTargets = [];
    drawBoard();
  }

  const piece = boardState[row][col];
  if (piece === "--") return;
  selectedSq   = [row, col];
  legalTargets = [];
  drawBoard();
}

// ── Drag (normal mode) ────────────────────────────────────────────
function onDragStart() {
  if (gameOver || gameMode === "ai_vs_ai" || blindMode) return;
  dragSrc    = [+this.dataset.row, +this.dataset.col];
  selectedSq = dragSrc;
  legalTargets = [];
  setTimeout(drawBoard, 0);
}

function onDrop(e) {
  e.preventDefault();
  if (!dragSrc || gameOver || gameMode === "ai_vs_ai" || blindMode) return;
  doHumanMove(dragSrc, [+this.dataset.row, +this.dataset.col]);
  dragSrc = null; selectedSq = null; legalTargets = [];
}

// ── Human move ────────────────────────────────────────────────────
function doHumanMove(start, end, notation) {
  if (gameOver) return;
  startThinking();
  setStatus("Processing…", "thinking");

  fetch("/move", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ start, end })
  })
  .then(r => r.json())
  .then(data => {
    lastMove = { from: start, to: end };

    // Blind mode feedback
    if (blindMode && notation) {
      if (data.board !== boardState) {  // move was accepted (board changed)
        const piece = boardState[start[0]][start[1]];
        const pieceName = getPieceName(piece);
        const captured  = boardState[end[0]][end[1]];
        let msg = `▶ You played ${notation.toUpperCase()} — ${pieceName} moved`;
        if (captured && captured !== "--") msg += ` capturing ${getPieceName(captured)}`;
        addBlindLog(msg, "player");
        setBlindFeedback("✓ Move accepted!", "success");
      }
    }

    applyData(data, data.was_capture);

    // AI response log in blind mode
    if (blindMode && data.moves && data.moves.length > 0) {
      const moves = data.moves;
      if (moves.length >= 2) {
        const aiNotation = moves[moves.length - 1];
        const aiStart    = notationToCoords(aiNotation.substring(0, 2));
        const aiEnd      = notationToCoords(aiNotation.substring(2, 4));
        if (aiStart && aiEnd) {
          const aiPiece = data.board[aiEnd[0]][aiEnd[1]];
          addBlindLog(
            `🤖 AI played ${aiNotation.toUpperCase()} — ${getPieceName(aiPiece)} moved`,
            "ai"
          );
        }
      }
    }
  })
  .catch(() => {
    stopThinking();
    setStatus("Error — retry", "ok");
    if (blindMode) setBlindFeedback("⚠ Network error — try again", "error");
  });
}

// ══════════════════════════════════════════════════════════════════
//  BLIND MODE — Core Logic
// ══════════════════════════════════════════════════════════════════

function toggleBlindMode() {
  blindMode = !blindMode;

  // Toggle body class for CSS cascading
  document.body.classList.toggle("blind-active", blindMode);

  // Toggle navbar button style
  blindToggleBtn.classList.toggle("active", blindMode);
  blindIcon.textContent  = blindMode ? "🧠" : "👁️";
  blindLabel.textContent = blindMode ? "Blind ON" : "Blind Mode";

  // Toggle banner
  blindBanner.classList.toggle("show", blindMode);

  // Toggle board overlay
  blindOverlay.classList.toggle("show", blindMode);

  // Toggle input bar below board
  blindInputBar.classList.toggle("show", blindMode);

  // Toggle help card (left panel)
  blindHelpCard.classList.toggle("show", blindMode);

  // Toggle log card (right panel)
  blindLogCard.classList.toggle("show", blindMode);

  // Hide/show legend when in blind mode
  if (legendCard) legendCard.style.display = blindMode ? "none" : "";

  if (blindMode) {
    // Entering blind mode
    updateBlindTurnIndicator();
    addBlindLog("🧠 Blind Chess Mode activated. Board is hidden.", "system");
    addBlindLog("📋 Starting position: White pieces on ranks 1-2, Black on ranks 7-8", "system");
    addBlindLog("💡 Example: type e2e4 then press Enter", "system");

    // Disable drag and clicks on board pieces
    drawBoard();   // redraw without drag handlers

    // Focus the input
    setTimeout(() => blindMoveInput && blindMoveInput.focus(), 150);
    setStatus("Blind Mode — type your move below ↓", "thinking");
  } else {
    // Exiting blind mode
    addBlindLog("👁️ Blind Mode deactivated. Board is visible again.", "system");
    drawBoard();   // redraw with drag handlers
    setStatus("Blind Mode OFF — your turn", "ok");
  }
}

// Enter key on blind input
document.addEventListener("DOMContentLoaded", () => {
  if (blindMoveInput) {
    blindMoveInput.addEventListener("keydown", e => {
      if (e.key === "Enter") submitBlindMove();
    });

    // Auto-uppercase display, format as user types
    blindMoveInput.addEventListener("input", () => {
      let v = blindMoveInput.value.toLowerCase().replace(/[^a-h1-8]/g, "");
      blindMoveInput.value = v;
      // Live validation colour
      if (v.length === 4) {
        const valid = isValidNotation(v);
        blindMoveInput.style.color = valid ? "#b8aeff" : "#e05252";
      } else {
        blindMoveInput.style.color = "#e0d8ff";
      }
    });
  }
});

function submitBlindMove() {
  if (!blindMode || gameOver) return;
  if (gameMode === "ai_vs_ai")  return;

  const notation = blindMoveInput.value.trim().toLowerCase();

  // Validation
  if (notation.length !== 4) {
    setBlindFeedback("✗ Enter exactly 4 characters (e.g. e2e4)", "error");
    shakeInput();
    return;
  }

  if (!isValidNotation(notation)) {
    setBlindFeedback("✗ Invalid format. Use file+rank+file+rank (e.g. e2e4)", "error");
    shakeInput();
    return;
  }

  const fromNotation = notation.substring(0, 2);
  const toNotation   = notation.substring(2, 4);
  const start        = notationToCoords(fromNotation);
  const end          = notationToCoords(toNotation);

  if (!start || !end) {
    setBlindFeedback("✗ Could not parse move. Check notation.", "error");
    shakeInput();
    return;
  }

  if (start[0] === end[0] && start[1] === end[1]) {
    setBlindFeedback("✗ Start and end squares are the same!", "error");
    shakeInput();
    return;
  }

  // Check if there's a piece on the source square
  const piece = boardState[start[0]][start[1]];
  if (piece === "--") {
    setBlindFeedback(`✗ No piece on ${fromNotation.toUpperCase()}!`, "error");
    addBlindLog(`✗ No piece on ${fromNotation.toUpperCase()} — try again`, "error-log");
    shakeInput();
    return;
  }

  // Check correct colour is moving
  const isWhitePiece = piece[0] === "w";
  if (gameMode === "human_vs_ai" && !isWhitePiece) {
    setBlindFeedback("✗ You play White! Move a white piece.", "error");
    shakeInput();
    return;
  }

  // Clear input and send move
  blindMoveInput.value = "";
  blindMoveInput.style.color = "#e0d8ff";
  setBlindFeedback("Sending move…", "");

  doHumanMove(start, end, notation);
}

// ── Notation helpers ──────────────────────────────────────────────
function notationToCoords(notation) {
  if (!notation || notation.length !== 2) return null;
  const file = FILES[notation[0]];
  const rank  = RANKS[notation[1]];
  if (file === undefined || rank === undefined) return null;
  return [rank, file];
}

function coordsToNotation(row, col) {
  return FILE_NAMES[col] + RANK_NAMES[row];
}

function isValidNotation(notation) {
  if (notation.length !== 4) return false;
  const validFiles = "abcdefgh";
  const validRanks = "12345678";
  return (
    validFiles.includes(notation[0]) &&
    validRanks.includes(notation[1]) &&
    validFiles.includes(notation[2]) &&
    validRanks.includes(notation[3])
  );
}

function getPieceName(piece) {
  if (!piece || piece === "--") return "Unknown";
  const names = {
    K:"King", Q:"Queen", R:"Rook", B:"Bishop", N:"Knight", p:"Pawn"
  };
  const color = piece[0] === "w" ? "White" : "Black";
  return `${color} ${names[piece[1]] || "Piece"}`;
}

// ── Blind UI helpers ──────────────────────────────────────────────
function addBlindLog(msg, type) {
  if (!blindLog) return;
  const entry = document.createElement("div");
  entry.classList.add("blind-log-entry", type);
  entry.textContent = msg;
  blindLog.appendChild(entry);
  blindLog.scrollTop = blindLog.scrollHeight;
}

function setBlindFeedback(msg, type) {
  if (!blindFeedback) return;
  blindFeedback.textContent = msg;
  blindFeedback.className   = "blind-feedback " + type;
  if (type === "success") {
    setTimeout(() => {
      blindFeedback.textContent = "Enter your next move…";
      blindFeedback.className   = "blind-feedback";
    }, 2500);
  }
}

function shakeInput() {
  if (!blindMoveInput) return;
  blindMoveInput.style.animation = "none";
  setTimeout(() => {
    blindMoveInput.style.animation = "";
    blindMoveInput.classList.add("shake");
    setTimeout(() => blindMoveInput.classList.remove("shake"), 400);
  }, 10);
}

function updateBlindTurnIndicator() {
  if (!blindTurnEl) return;
  blindTurnEl.textContent = whiteTurn ? "⬜ White to move" : "⬛ Black to move";
}

// ══════════════════════════════════════════════════════════════════
//  AI vs AI
// ══════════════════════════════════════════════════════════════════

function startAiVsAi() {
  if (aiVsAiTimer) return;
  aiVsAiTimer = setInterval(doAiMove, 900);
}

function stopAiVsAi() {
  clearInterval(aiVsAiTimer);
  aiVsAiTimer = null;
}

function doAiMove() {
  if (gameOver) { stopAiVsAi(); return; }
  fetch("/ai_move", { method: "POST" })
    .then(r => r.json())
    .then(data => {
      const moves = data.moves || [];
      if (moves.length >= 1) {
        const last = moves[moves.length - 1];
        if (last && last.length === 4) {
          const s = notationToCoords(last.substring(0,2));
          const e = notationToCoords(last.substring(2,4));
          if (s && e) lastMove = { from: s, to: e };
        }
      }
      applyData(data, data.was_capture);
    })
    .catch(() => stopAiVsAi());
}

// ── Mode switcher ─────────────────────────────────────────────────
function setMode(btn) {
  document.querySelectorAll(".mode-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  gameMode = btn.dataset.mode;

  stopAiVsAi();
  stopThinking();
  gameOver     = false;
  lastMove     = null;
  selectedSq   = null;
  legalTargets = [];

  if (modeLabel) {
    const labels = {
      human_vs_ai:"You vs AI", ai_vs_ai:"AI vs AI", human_vs_human:"Human vs Human"
    };
    modeLabel.textContent = labels[gameMode] || gameMode;
  }

  fetch("/set_mode", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: gameMode })
  })
  .then(r => r.json())
  .then(data => {
    boardState = data.board;
    drawBoard();
    updateMoves([]);
    updateEval(0);
    updateCaptured(data.board);

    if (gameMode === "ai_vs_ai") {
      if (blindMode) toggleBlindMode();  // turn off blind in AI vs AI
      setStatus("AI vs AI — watching!", "thinking");
      setTimeout(startAiVsAi, 800);
    } else if (gameMode === "human_vs_human") {
      setStatus("Human vs Human — White's turn", "ok");
    } else {
      setStatus(blindMode ? "Blind Mode — type your move ↓" : "Your turn!", "ok");
    }
  });
}

// ── New Game ──────────────────────────────────────────────────────
function newGame() {
  stopAiVsAi();
  stopThinking();
  gameOver     = false;
  lastMove     = null;
  selectedSq   = null;
  legalTargets = [];

  fetch("/newgame", { method: "POST" })
    .then(r => r.json())
    .then(data => {
      boardState = data.board;
      whiteTurn  = true;
      drawBoard();
      updateMoves([]);
      updateEval(0);
      updateCaptured(data.board);
      updateBlindTurnIndicator();

      // Clear blind log
      if (blindLog) {
        blindLog.innerHTML = "";
        addBlindLog("♟ New game started. Starting position restored.", "system");
        if (blindMode) addBlindLog("💡 White moves first — e.g. type e2e4", "system");
      }

      if (gameMode === "ai_vs_ai") {
        setStatus("New game — AI vs AI!", "thinking");
        setTimeout(startAiVsAi, 600);
      } else if (gameMode === "human_vs_human") {
        setStatus("New game — White's turn", "ok");
      } else {
        setStatus(blindMode ? "New game — type your move ↓" : "New game — your turn!", "ok");
      }

      if (blindMode) {
        setBlindFeedback("New game! White moves first.", "success");
        setTimeout(() => blindMoveInput && blindMoveInput.focus(), 200);
      }
    });
}

// ── Undo ──────────────────────────────────────────────────────────
function undoMove() {
  if (gameMode === "ai_vs_ai") return;
  stopThinking();
  gameOver = false;

  fetch("/undo", { method: "POST" })
    .then(r => r.json())
    .then(data => {
      boardState   = data.board;
      whiteTurn    = data.white_turn !== undefined ? data.white_turn : whiteTurn;
      lastMove     = null;
      selectedSq   = null;
      legalTargets = [];
      drawBoard();
      updateMoves(data.moves || []);
      updateCaptured(data.board);
      updateBlindTurnIndicator();
      setStatus("Move undone — your turn", "ok");
      if (blindMode) {
        addBlindLog("↩ Move undone", "system");
        setBlindFeedback("Move undone — enter your move", "success");
        setTimeout(() => blindMoveInput && blindMoveInput.focus(), 100);
      }
    });
}

// ── Flip ─────────────────────────────────────────────────────────
function flipBoard() { flipped = !flipped; drawBoard(); }

// ── Difficulty ────────────────────────────────────────────────────
function setDifficulty(btn) {
  document.querySelectorAll(".diff-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  const level = btn.dataset.value;
  stopThinking();
  gameOver = false;
  const side = gameMode === "ai_vs_ai" ? "both" : "black";
  fetch("/difficulty", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ level, side })
  });
  const label = btn.querySelector(".diff-label").textContent;
  setStatus(`Difficulty → ${label}. Click New Game!`, "ok");
  if (blindMode) addBlindLog(`⚙ Difficulty changed to ${label} (${level} ELO)`, "system");
}

// ── Eval ─────────────────────────────────────────────────────────
function updateEval(score) {
  const pct = Math.min(100, Math.max(0, 50 + score * 4));
  evalFill.style.height = pct + "%";
  evalScoreEl.textContent = (score >= 0 ? "+" : "") + parseFloat(score).toFixed(1);
}

// ── Move list ─────────────────────────────────────────────────────
function updateMoves(moves) {
  movesDiv.innerHTML = "";
  moveCounterEl.textContent = `${moves.length} move${moves.length !== 1 ? "s" : ""}`;
  moves.forEach((m, i) => {
    const el = document.createElement("div");
    el.classList.add("move-entry");
    if (i % 2 === 0) el.classList.add("white-move");
    if (i === moves.length - 1) el.classList.add("latest");
    const num = Math.floor(i / 2) + 1;
    el.innerHTML = i % 2 === 0
      ? `<span class="move-number">${num}.</span>${m}` : m;
    movesDiv.appendChild(el);
  });
  movesDiv.scrollTop = movesDiv.scrollHeight;
}

// ── Captured ─────────────────────────────────────────────────────
function updateCaptured(board) {
  const start = {wQ:1,wR:2,wB:2,wN:2,wp:8,bQ:1,bR:2,bB:2,bN:2,bp:8};
  const live  = {};
  for (const row of board) for (const sq of row)
    if (sq !== "--") live[sq] = (live[sq] || 0) + 1;
  let cW = "", cB = "";
  for (const [p, max] of Object.entries(start)) {
    const gone = max - (live[p] || 0);
    for (let i = 0; i < gone; i++)
      p[0] === "b" ? (cW += pieceSymbols[p]) : (cB += pieceSymbols[p]);
  }
  document.getElementById("captured-by-white").textContent = cW;
  document.getElementById("captured-by-black").textContent = cB;
}

// ── ELOs ─────────────────────────────────────────────────────────
function updateElos(data) {
  if (data.white_rating) { whiteEloEl.textContent = data.white_rating; navRatingEl.textContent = data.white_rating; }
  if (data.black_rating)   blackEloEl.textContent = data.black_rating;
}

// ── Status ───────────────────────────────────────────────────────
function setStatus(msg, type) {
  statusTextEl.textContent = msg;
  statusDotEl.className    = "status-dot";
  statusDotEl.classList.add(type === "thinking" ? "thinking-dot" : "status-ok");
}

// ── Thinking overlay ──────────────────────────────────────────────
function startThinking() { thinkOverlay.classList.add("show"); }
function stopThinking()  { thinkOverlay.classList.remove("show"); }

// ── Modal ─────────────────────────────────────────────────────────
function showModal(icon, title, sub) {
  modalIcon.textContent  = icon;
  modalTitle.textContent = title;
  modalSub.textContent   = sub;
  modalOverlay.classList.add("show");
}
function closeModal() { modalOverlay.classList.remove("show"); }
