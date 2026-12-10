(function () {
  const AI = window.Connect4AI;
  const ROWS = AI.ROWS;
  const COLS = AI.COLS;

  const AGENT_LABELS = {
    human: "Human",
    alphabeta: "Alpha-Beta (d=5)",
    minimax: "Minimax (d=3)",
    montecarlo: "Monte Carlo",
    random: "Random",
  };

  // DOM refs
  const boardEl = document.getElementById("board");
  const evalRowEl = document.getElementById("eval-row");
  const turnDotEl = document.getElementById("turn-dot");
  const modePillEl = document.getElementById("mode-pill");
  const statusTextEl = document.getElementById("status-text");
  const stageHintEl = document.getElementById("stage-hint");
  const moveCounterEl = document.getElementById("move-counter");
  const p1Select = document.getElementById("p1-select");
  const p2Select = document.getElementById("p2-select");
  const btnNew = document.getElementById("btn-new");
  const btnUndo = document.getElementById("btn-undo");
  const btnPause = document.getElementById("btn-pause");
  const cvdBtn = document.getElementById("cvd-btn");
  const presetPlay = document.getElementById("preset-play");
  const presetAbMm = document.getElementById("preset-ab-mm");
  const presetAbMc = document.getElementById("preset-ab-mc");
  const telemetryAgentEl = document.getElementById("telemetry-agent");
  const reasonBoxEl = document.getElementById("reason-box");
  const mNodesEl = document.getElementById("m-nodes");
  const mCutoffsEl = document.getElementById("m-cutoffs");
  const mTimeEl = document.getElementById("m-time");
  const mColEl = document.getElementById("m-col");
  const logListEl = document.getElementById("log-list");
  const logCountEl = document.getElementById("log-count");

  let worker = null;
  try {
    worker = new Worker("./worker.js");
  } catch {
    worker = null;
  }

  let state = {
    board: AI.createBoard(),
    currentPlayer: 1,
    gameOver: false,
    winner: 0,
    winningCells: null,
    lastMove: null,
    history: [], // { row, col, player, agent, telemetry }
    thinking: false,
    paused: false,
    hoverCol: -1,
    requestId: 0,
    aiTimer: null,
  };

  function agentFor(player) {
    return player === 1 ? p1Select.value : p2Select.value;
  }

  function isAIvAI() {
    return p1Select.value !== "human" && p2Select.value !== "human";
  }

  function buildGrid() {
    evalRowEl.innerHTML = "";
    for (let c = 0; c < COLS; c++) {
      const colEl = document.createElement("div");
      colEl.className = "eval-col";
      colEl.dataset.col = String(c);
      colEl.innerHTML = `
        <span class="eval-col__val">—</span>
        <div class="eval-col__track"><div class="eval-col__bar"></div></div>
        <span class="eval-col__idx">${c + 1}</span>
      `;
      evalRowEl.appendChild(colEl);
    }

    boardEl.innerHTML = "";
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.setAttribute("role", "gridcell");
        cell.addEventListener("mouseenter", () => setHoverCol(c));
        cell.addEventListener("mouseleave", () => setHoverCol(-1));
        cell.addEventListener("click", () => handleHumanClick(c));
        boardEl.appendChild(cell);
      }
    }
  }

  function setHoverCol(col) {
    state.hoverCol = col;
    const canDrop = !state.gameOver && !state.thinking && agentFor(state.currentPlayer) === "human";
    const cells = boardEl.children;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const c = Number(cell.dataset.col);
      cell.classList.toggle("cell--col-hover", canDrop && c === col);
      cell.classList.toggle("cell--disabled", !canDrop);
    }
  }

  function renderBoard() {
    const winSet = new Set(
      (state.winningCells || []).map(([r, c]) => `${r},${c}`)
    );
    const cells = boardEl.children;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const r = Number(cell.dataset.row);
      const c = Number(cell.dataset.col);
      const val = state.board[r][c];
      const existing = cell.firstElementChild;

      if (val === 0) {
        if (existing) cell.innerHTML = "";
      } else {
        const disc = existing || document.createElement("div");
        const isLast = state.lastMove && state.lastMove.row === r && state.lastMove.col === c;
        const isWin = winSet.has(`${r},${c}`);
        disc.className = `disc disc--p${val}${isLast ? " disc--last" : ""}${isWin ? " disc--win" : ""}`;
        if (!existing) cell.appendChild(disc);
      }
    }
    setHoverCol(state.hoverCol);
  }

  function renderStatus() {
    moveCounterEl.textContent = `Move ${state.history.length}`;
    btnUndo.disabled = state.thinking || state.history.length === 0 || isAIvAI();
    btnPause.hidden = !isAIvAI() || state.gameOver;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
    stageHintEl.textContent = isAIvAI()
      ? "Watching AI vs AI · column scores update on each move · use Pause to inspect a turn"
      : p1Select.value === "human" && p2Select.value === "human"
        ? "Click any column to drop a disc · 2-player local match"
        : "Click any column to drop a disc · column scores update on each AI move";

    if (state.gameOver) {
      modePillEl.textContent = "Finished";
      if (state.winner === 0) {
        statusTextEl.textContent = "Draw — board is full";
        turnDotEl.className = "disc-dot";
      } else {
        const who = AGENT_LABELS[agentFor(state.winner)];
        statusTextEl.textContent = `Player ${state.winner} (${who}) wins!`;
        turnDotEl.className = `disc-dot${state.winner === 2 ? " disc-dot--p2" : ""}`;
      }
      return;
    }

    const p = state.currentPlayer;
    const agent = agentFor(p);
    turnDotEl.className = `disc-dot${p === 2 ? " disc-dot--p2" : ""}`;
    modePillEl.textContent = isAIvAI()
      ? (state.paused ? "Paused" : "AI vs AI")
      : (p1Select.value === "human" && p2Select.value === "human" ? "2 Player" : "Playing");

    if (agent === "human") {
      statusTextEl.textContent = `Your turn (Player ${p}) — click a column`;
    } else if (state.paused) {
      statusTextEl.textContent = `Paused · P${p} (${AGENT_LABELS[agent]})`;
    } else {
      statusTextEl.textContent = state.thinking
        ? `P${p} (${AGENT_LABELS[agent]}) thinking…`
        : `P${p} (${AGENT_LABELS[agent]}) to move`;
    }
  }

  function formatScore(val, isMC, winRate) {
    if (val === null || val === undefined) return "full";
    if (isMC) return `${winRate}%`;
    if (val >= 500000) return "WIN";
    if (val <= -500000) return "LOSS";
    if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
    return `${val > 0 ? "+" : ""}${val}`;
  }

  function renderEvalBars(result) {
    const cols = evalRowEl.children;
    if (!result || !result.scores) {
      for (let c = 0; c < COLS; c++) {
        cols[c].className = "eval-col";
        cols[c].querySelector(".eval-col__val").textContent = "—";
        cols[c].querySelector(".eval-col__bar").style.height = "0%";
      }
      return;
    }

    const numeric = result.scores.filter((s) => s !== null);
    const min = numeric.length ? Math.min(...numeric) : 0;
    const max = numeric.length ? Math.max(...numeric) : 1;
    const span = max - min;

    for (let c = 0; c < COLS; c++) {
      const val = result.scores[c];
      const colEl = cols[c];
      const valEl = colEl.querySelector(".eval-col__val");
      const barEl = colEl.querySelector(".eval-col__bar");

      if (val === null) {
        colEl.className = "eval-col eval-col--full";
        valEl.textContent = "full";
        barEl.style.height = "0%";
        continue;
      }

      const isBest = c === result.move;
      colEl.className = `eval-col${isBest ? " eval-col--best" : ""}`;
      valEl.textContent = formatScore(val, result.isMonteCarlo, result.winRates && result.winRates[c]);

      let pct;
      if (result.isMonteCarlo && result.winRates) {
        pct = Math.max(8, result.winRates[c]);
      } else if (span === 0) {
        pct = isBest ? 70 : 40;
      } else {
        pct = Math.round(14 + ((val - min) / span) * 86);
      }
      barEl.style.height = `${pct}%`;
    }
  }

  function renderTelemetry(player, agent, result) {
    if (!result) {
      telemetryAgentEl.textContent = "—";
      reasonBoxEl.innerHTML =
        "<span>Decision:</span> Drop a disc or start an AI match to inspect how each column is scored.";
      mNodesEl.textContent = "—";
      mCutoffsEl.textContent = "—";
      mTimeEl.textContent = "—";
      mColEl.textContent = "—";
      return;
    }
    telemetryAgentEl.textContent = `P${player} · ${AGENT_LABELS[agent]}`;
    reasonBoxEl.innerHTML = `<span>Decision:</span> ${result.reason}`;
    mNodesEl.textContent = result.nodes.toLocaleString();
    mCutoffsEl.textContent = result.cutoffs ? result.cutoffs.toLocaleString() : "0";
    mTimeEl.textContent = `${result.elapsedMs.toFixed(1)} ms`;
    mColEl.textContent = `Col ${result.move + 1}`;
  }

  function renderLog() {
    logCountEl.textContent = `${state.history.length} ${state.history.length === 1 ? "move" : "moves"}`;
    if (state.history.length === 0) {
      logListEl.innerHTML = `<li class="log-empty">No moves yet.</li>`;
      return;
    }
    const items = [...state.history].reverse().map((entry, idx) => {
      const moveNum = state.history.length - idx;
      const meta = entry.telemetry
        ? `${entry.telemetry.nodes.toLocaleString()} nodes${entry.telemetry.cutoffs ? ` · ${entry.telemetry.cutoffs.toLocaleString()} cut` : ""} · ${entry.telemetry.elapsedMs.toFixed(1)}ms`
        : "manual";
      return `<li class="log-item"><span><strong>#${moveNum} P${entry.player}</strong> · col ${entry.col + 1} (${AGENT_LABELS[entry.agent]})</span><span>${meta}</span></li>`;
    });
    logListEl.innerHTML = items.join("");
  }

  function applyMove(col, telemetry) {
    const top = AI.getTopPositions(state.board);
    const row = top[col];
    if (row < 0 || state.gameOver) return;

    const player = state.currentPlayer;
    const agent = agentFor(player);
    state.board[row][col] = player;
    state.lastMove = { row, col };
    state.history.push({ row, col, player, agent, telemetry });

    if (AI.checkWinAt(state.board, row, col, player)) {
      state.gameOver = true;
      state.winner = player;
      state.winningCells = AI.getWinningCells(state.board, player);
    } else if (AI.isBoardFull(AI.getTopPositions(state.board))) {
      state.gameOver = true;
      state.winner = 0;
    } else {
      state.currentPlayer = 3 - player;
    }

    renderBoard();
    renderStatus();
    renderLog();
    if (telemetry) {
      renderEvalBars(telemetry);
      renderTelemetry(player, agent, telemetry);
    }

    if (!state.gameOver) {
      scheduleTurn();
    }
  }

  function handleHumanClick(col) {
    if (state.gameOver || state.thinking) return;
    if (agentFor(state.currentPlayer) !== "human") return;
    const top = AI.getTopPositions(state.board);
    if (top[col] < 0) return;
    applyMove(col, null);
  }

  function scheduleTurn() {
    clearTimeout(state.aiTimer);
    if (state.gameOver || state.paused) return;
    const agent = agentFor(state.currentPlayer);
    if (agent === "human") return;

    const delay = isAIvAI() ? 380 : 140;
    state.aiTimer = setTimeout(() => runAITurn(agent), delay);
  }

  function runAITurn(agent) {
    if (state.gameOver || state.paused) return;
    state.thinking = true;
    renderStatus();
    const reqId = ++state.requestId;
    const boardCopy = state.board.map((r) => Array.from(r));
    const player = state.currentPlayer;

    const finish = (result) => {
      if (reqId !== state.requestId || state.gameOver) return;
      state.thinking = false;
      if (result.move >= 0) {
        applyMove(result.move, result);
      } else {
        renderStatus();
      }
    };

    if (worker) {
      worker.onmessage = (e) => {
        if (e.data.id === reqId) finish(e.data.result);
      };
      worker.postMessage({ id: reqId, board: boardCopy, player, agent });
    } else {
      const result = AI.chooseMove(state.board, player, agent);
      finish(result);
    }
  }

  function resetGame() {
    clearTimeout(state.aiTimer);
    state.requestId++;
    state.board = AI.createBoard();
    state.currentPlayer = 1;
    state.gameOver = false;
    state.winner = 0;
    state.winningCells = null;
    state.lastMove = null;
    state.history = [];
    state.thinking = false;
    state.paused = false;

    renderBoard();
    renderStatus();
    renderEvalBars(null);
    renderTelemetry(1, agentFor(1), null);
    renderLog();
    scheduleTurn();
  }

  function undoMove() {
    if (state.thinking || state.history.length === 0 || isAIvAI()) return;
    clearTimeout(state.aiTimer);
    state.requestId++;

    // Undo back to the human's turn (usually 2 plies: AI reply + human move)
    let popped = 0;
    while (state.history.length > 0 && popped < 2) {
      const last = state.history.pop();
      state.board[last.row][last.col] = 0;
      state.currentPlayer = last.player;
      popped++;
      if (agentFor(last.player) === "human") break;
    }

    state.gameOver = false;
    state.winner = 0;
    state.winningCells = null;
    const prev = state.history[state.history.length - 1] || null;
    state.lastMove = prev ? { row: prev.row, col: prev.col } : null;

    renderBoard();
    renderStatus();
    renderLog();
    renderEvalBars(prev && prev.telemetry ? prev.telemetry : null);
  }

  // Event wiring
  btnNew.addEventListener("click", resetGame);
  btnUndo.addEventListener("click", undoMove);
  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    renderStatus();
    if (!state.paused) scheduleTurn();
  });
  cvdBtn.addEventListener("click", () => {
    const on = document.body.classList.toggle("cvd");
    cvdBtn.classList.toggle("on", on);
    cvdBtn.setAttribute("aria-pressed", String(on));
  });

  function syncPresetChips() {
    presetPlay.classList.toggle("on", p1Select.value === "human" && p2Select.value === "alphabeta");
    presetAbMm.classList.toggle("on", p1Select.value === "alphabeta" && p2Select.value === "minimax");
    presetAbMc.classList.toggle("on", p1Select.value === "alphabeta" && p2Select.value === "montecarlo");
  }

  p1Select.addEventListener("change", () => { syncPresetChips(); resetGame(); });
  p2Select.addEventListener("change", () => { syncPresetChips(); resetGame(); });

  presetPlay.addEventListener("click", () => {
    p1Select.value = "human";
    p2Select.value = "alphabeta";
    syncPresetChips();
    resetGame();
  });
  presetAbMm.addEventListener("click", () => {
    p1Select.value = "alphabeta";
    p2Select.value = "minimax";
    syncPresetChips();
    resetGame();
  });
  presetAbMc.addEventListener("click", () => {
    p1Select.value = "alphabeta";
    p2Select.value = "montecarlo";
    syncPresetChips();
    resetGame();
  });

  buildGrid();
  resetGame();
})();
