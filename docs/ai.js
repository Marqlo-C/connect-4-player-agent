/**
 * Connect 4 AI Engine — JavaScript port of marqlo_players_final_ver.py & montecarlo.py.
 * Runs in a Web Worker (browser) or Node.js (tests).
 */
(function (root) {
  const ROWS = 6;
  const COLS = 7;
  const CENTER_ORDER = [3, 2, 4, 1, 5, 0, 6];

  function createBoard() {
    return Array.from({ length: ROWS }, () => new Int8Array(COLS));
  }

  function cloneBoard(board) {
    return board.map((row) => new Int8Array(row));
  }

  function getTopPositions(board) {
    const top = new Int8Array(COLS);
    for (let c = 0; c < COLS; c++) {
      let r = ROWS - 1;
      while (r >= 0 && board[r][c] !== 0) r--;
      top[c] = r;
    }
    return top;
  }

  function getValidMoves(top, centerFirst) {
    const order = centerFirst ? CENTER_ORDER : [0, 1, 2, 3, 4, 5, 6];
    const moves = [];
    for (let i = 0; i < order.length; i++) {
      const c = order[i];
      if (top[c] >= 0) moves.push(c);
    }
    return moves;
  }

  function checkWinAt(board, row, col, player) {
    const dirs = [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ];
    for (let d = 0; d < 4; d++) {
      const dr = dirs[d][0];
      const dc = dirs[d][1];
      let count = 1;
      for (let s = 1; s < 4; s++) {
        const r = row + dr * s;
        const c = col + dc * s;
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS || board[r][c] !== player) break;
        count++;
      }
      for (let s = 1; s < 4; s++) {
        const r = row - dr * s;
        const c = col - dc * s;
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS || board[r][c] !== player) break;
        count++;
      }
      if (count >= 4) return true;
    }
    return false;
  }

  function getWinningCells(board, player) {
    const dirs = [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c] !== player) continue;
        for (let d = 0; d < 4; d++) {
          const dr = dirs[d][0];
          const dc = dirs[d][1];
          const cells = [[r, c]];
          for (let s = 1; s < 4; s++) {
            const nr = r + dr * s;
            const nc = c + dc * s;
            if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== player) break;
            cells.push([nr, nc]);
          }
          if (cells.length === 4) return cells;
        }
      }
    }
    return null;
  }

  function isBoardFull(top) {
    for (let c = 0; c < COLS; c++) {
      if (top[c] >= 0) return false;
    }
    return true;
  }

  /** Exact window heuristic from marqlo_players_final_ver.py */
  function evaluateWindow(a, b, c, d, player, opponent) {
    let pCount = 0;
    let oCount = 0;
    let eCount = 0;
    const vals = [a, b, c, d];
    for (let i = 0; i < 4; i++) {
      if (vals[i] === player) pCount++;
      else if (vals[i] === opponent) oCount++;
      else eCount++;
    }
    let score = 0;
    if (pCount === 4) score += 100000;
    else if (pCount === 3 && eCount === 1) score += 100;
    else if (pCount === 2 && eCount === 2) score += 10;

    if (oCount === 3 && eCount === 1) score -= 80;
    else if (oCount === 2 && eCount === 2) score -= 5;
    return score;
  }

  function evaluateBoard(board, top, player, lastRow, lastCol, lastPlayer) {
    if (lastCol >= 0 && lastRow >= 0 && checkWinAt(board, lastRow, lastCol, lastPlayer)) {
      return lastPlayer === player ? 1000000 : -1000000;
    }
    if (isBoardFull(top)) return 0;

    const opponent = 3 - player;
    let score = 0;

    // Horizontal
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c <= COLS - 4; c++) {
        score += evaluateWindow(
          board[r][c],
          board[r][c + 1],
          board[r][c + 2],
          board[r][c + 3],
          player,
          opponent
        );
      }
    }
    // Vertical
    for (let r = 0; r <= ROWS - 4; r++) {
      for (let c = 0; c < COLS; c++) {
        score += evaluateWindow(
          board[r][c],
          board[r + 1][c],
          board[r + 2][c],
          board[r + 3][c],
          player,
          opponent
        );
      }
    }
    // Positive diagonal
    for (let r = 0; r <= ROWS - 4; r++) {
      for (let c = 0; c <= COLS - 4; c++) {
        score += evaluateWindow(
          board[r][c],
          board[r + 1][c + 1],
          board[r + 2][c + 2],
          board[r + 3][c + 3],
          player,
          opponent
        );
      }
    }
    // Negative diagonal
    for (let r = 3; r < ROWS; r++) {
      for (let c = 0; c <= COLS - 4; c++) {
        score += evaluateWindow(
          board[r][c],
          board[r - 1][c + 1],
          board[r - 2][c + 2],
          board[r - 3][c + 3],
          player,
          opponent
        );
      }
    }
    // Center column bonus (+3 per piece)
    const center = 3;
    for (let r = 0; r < ROWS; r++) {
      if (board[r][center] === player) score += 3;
    }

    return score;
  }

  /** Exact check_immediate_move from marqlo_players_final_ver.py */
  function checkImmediateMove(board, top, player) {
    const opponent = 3 - player;
    const valid = getValidMoves(top, false);
    for (let i = 0; i < valid.length; i++) {
      const c = valid[i];
      const r = top[c];
      board[r][c] = player;
      const win = checkWinAt(board, r, c, player);
      board[r][c] = 0;
      if (win) return { col: c, reason: "Immediate win" };
    }
    for (let i = 0; i < valid.length; i++) {
      const c = valid[i];
      const r = top[c];
      board[r][c] = opponent;
      const block = checkWinAt(board, r, c, opponent);
      board[r][c] = 0;
      if (block) return { col: c, reason: "Immediate block" };
    }
    return null;
  }

  function countPieces(board) {
    let n = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c] !== 0) n++;
      }
    }
    return n;
  }

  function chooseMove(boardInput, player, agent, options) {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const board = cloneBoard(boardInput);
    const top = getTopPositions(board);
    const valid = getValidMoves(top, false);
    const opts = options || {};

    if (valid.length === 0) {
      return { move: -1, scores: Array(COLS).fill(null), nodes: 0, cutoffs: 0, elapsedMs: 0, reason: "No legal moves" };
    }

    if (agent === "random") {
      const pick = valid[Math.floor(Math.random() * valid.length)];
      const scores = Array(COLS).fill(null);
      valid.forEach((c) => (scores[c] = c === pick ? 1 : 0));
      return {
        move: pick,
        scores,
        nodes: valid.length,
        cutoffs: 0,
        depth: 0,
        elapsedMs: elapsed(t0),
        reason: "Uniform random legal column",
      };
    }

    if (agent === "montecarlo") {
      return runMonteCarlo(board, top, player, opts.sims || 1001, t0);
    }

    // Minimax & Alpha-Beta opening book + 1-ply immediate win/block check
    if (countPieces(board) === 0 && top[3] >= 0) {
      const scores = Array(COLS).fill(null);
      valid.forEach((c) => (scores[c] = c === 3 ? 3 : 0));
      return {
        move: 3,
        scores,
        nodes: 1,
        cutoffs: 0,
        depth: 0,
        elapsedMs: elapsed(t0),
        reason: "Opening center heuristic",
      };
    }

    const immediate = checkImmediateMove(board, top, player);
    if (immediate) {
      const scores = Array(COLS).fill(null);
      valid.forEach((c) => {
        scores[c] = c === immediate.col ? (immediate.reason === "Immediate win" ? 1000000 : 500000) : 0;
      });
      return {
        move: immediate.col,
        scores,
        nodes: valid.length * 2,
        cutoffs: 0,
        depth: 1,
        elapsedMs: elapsed(t0),
        reason: immediate.reason,
      };
    }

    if (agent === "minimax") {
      const depth = opts.depth || 3;
      return runMinimax(board, top, player, depth, t0);
    }

    // Default: alpha-beta (depth 5, center-first ordering)
    const depth = opts.depth || 5;
    return runAlphaBeta(board, top, player, depth, t0);
  }

  function elapsed(t0) {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    return Math.round((now - t0) * 10) / 10;
  }

  function runMinimax(board, top, player, depth, t0) {
    const opponent = 3 - player;
    let nodes = 0;

    function minVal(d, lastR, lastC, lastP) {
      nodes++;
      if (checkWinAt(board, lastR, lastC, lastP) || isBoardFull(top) || d === 0) {
        return evaluateBoard(board, top, player, lastR, lastC, lastP);
      }
      let v = Infinity;
      const moves = getValidMoves(top, false);
      for (let i = 0; i < moves.length; i++) {
        const c = moves[i];
        const r = top[c];
        board[r][c] = opponent;
        top[c]--;
        const child = maxVal(d - 1, r, c, opponent);
        top[c]++;
        board[r][c] = 0;
        if (child < v) v = child;
      }
      return v;
    }

    function maxVal(d, lastR, lastC, lastP) {
      nodes++;
      if (checkWinAt(board, lastR, lastC, lastP) || isBoardFull(top) || d === 0) {
        return evaluateBoard(board, top, player, lastR, lastC, lastP);
      }
      let v = -Infinity;
      const moves = getValidMoves(top, false);
      for (let i = 0; i < moves.length; i++) {
        const c = moves[i];
        const r = top[c];
        board[r][c] = player;
        top[c]--;
        const child = minVal(d - 1, r, c, player);
        top[c]++;
        board[r][c] = 0;
        if (child > v) v = child;
      }
      return v;
    }

    const moves = getValidMoves(top, false);
    const scores = Array(COLS).fill(null);
    let bestScore = -Infinity;
    let bestMove = moves[0];

    for (let i = 0; i < moves.length; i++) {
      const c = moves[i];
      const r = top[c];
      board[r][c] = player;
      top[c]--;
      const s = minVal(depth - 1, r, c, player);
      top[c]++;
      board[r][c] = 0;
      scores[c] = s;
      if (s > bestScore) {
        bestScore = s;
        bestMove = c;
      }
    }

    return {
      move: bestMove,
      scores,
      nodes,
      cutoffs: 0,
      depth,
      elapsedMs: elapsed(t0),
      reason: `Minimax search (depth ${depth})`,
    };
  }

  function runAlphaBeta(board, top, player, depth, t0) {
    const opponent = 3 - player;
    let nodes = 0;
    let cutoffs = 0;

    function minVal(d, alpha, beta, lastR, lastC, lastP) {
      nodes++;
      if (checkWinAt(board, lastR, lastC, lastP) || isBoardFull(top) || d === 0) {
        return evaluateBoard(board, top, player, lastR, lastC, lastP);
      }
      let v = Infinity;
      const moves = getValidMoves(top, true);
      for (let i = 0; i < moves.length; i++) {
        const c = moves[i];
        const r = top[c];
        board[r][c] = opponent;
        top[c]--;
        const child = maxVal(d - 1, alpha, beta, r, c, opponent);
        top[c]++;
        board[r][c] = 0;
        if (child < v) v = child;
        if (v <= alpha) {
          cutoffs++;
          return v;
        }
        if (v < beta) beta = v;
      }
      return v;
    }

    function maxVal(d, alpha, beta, lastR, lastC, lastP) {
      nodes++;
      if (checkWinAt(board, lastR, lastC, lastP) || isBoardFull(top) || d === 0) {
        return evaluateBoard(board, top, player, lastR, lastC, lastP);
      }
      let v = -Infinity;
      const moves = getValidMoves(top, true);
      for (let i = 0; i < moves.length; i++) {
        const c = moves[i];
        const r = top[c];
        board[r][c] = player;
        top[c]--;
        const child = minVal(d - 1, alpha, beta, r, c, player);
        top[c]++;
        board[r][c] = 0;
        if (child > v) v = child;
        if (v >= beta) {
          cutoffs++;
          return v;
        }
        if (v > alpha) alpha = v;
      }
      return v;
    }

    const moves = getValidMoves(top, true);
    const scores = Array(COLS).fill(null);
    let bestScore = -Infinity;
    let bestMove = moves[0];
    let alpha = -Infinity;
    const beta = Infinity;

    for (let i = 0; i < moves.length; i++) {
      const c = moves[i];
      const r = top[c];
      board[r][c] = player;
      top[c]--;
      const s = minVal(depth - 1, alpha, beta, r, c, player);
      top[c]++;
      board[r][c] = 0;
      scores[c] = s;
      if (s > bestScore) {
        bestScore = s;
        bestMove = c;
      }
      if (bestScore > alpha) alpha = bestScore;
    }

    return {
      move: bestMove,
      scores,
      nodes,
      cutoffs,
      depth,
      elapsedMs: elapsed(t0),
      reason: `Alpha-Beta (depth ${depth}, center-first)`,
    };
  }

  /** Exact port of montecarlo.py: 1,001 random playouts, +1 win / -1 loss */
  function runMonteCarlo(board, top, player, numSims, t0) {
    const valid = getValidMoves(top, false);
    const netScore = new Int32Array(COLS);
    const wins = new Int32Array(COLS);
    const plays = new Int32Array(COLS);

    for (let sim = 0; sim < numSims; sim++) {
      const firstCol = valid[Math.floor(Math.random() * valid.length)];
      plays[firstCol]++;
      const simBoard = cloneBoard(board);
      const simTop = new Int8Array(top);

      let p = player;
      let c = firstCol;
      let r = simTop[c];
      simBoard[r][c] = p;
      simTop[c]--;

      let winner = 0;
      if (checkWinAt(simBoard, r, c, p)) {
        winner = p;
      } else {
        while (!isBoardFull(simTop)) {
          p = 3 - p;
          const legal = getValidMoves(simTop, false);
          c = legal[Math.floor(Math.random() * legal.length)];
          r = simTop[c];
          simBoard[r][c] = p;
          simTop[c]--;
          if (checkWinAt(simBoard, r, c, p)) {
            winner = p;
            break;
          }
        }
      }

      if (winner === player) {
        netScore[firstCol] += 1;
        wins[firstCol] += 1;
      } else if (winner !== 0) {
        netScore[firstCol] -= 1;
      }
    }

    const scores = Array(COLS).fill(null);
    const winRates = Array(COLS).fill(null);
    let bestMove = valid[0];
    let bestNet = -Infinity;

    for (let i = 0; i < valid.length; i++) {
      const c = valid[i];
      scores[c] = netScore[c];
      winRates[c] = plays[c] > 0 ? Math.round((wins[c] / plays[c]) * 100) : 0;
      if (netScore[c] > bestNet) {
        bestNet = netScore[c];
        bestMove = c;
      }
    }

    return {
      move: bestMove,
      scores,
      winRates,
      nodes: numSims,
      cutoffs: 0,
      depth: numSims,
      isMonteCarlo: true,
      elapsedMs: elapsed(t0),
      reason: `Monte Carlo (${numSims.toLocaleString()} random rollouts)`,
    };
  }

  const api = {
    ROWS,
    COLS,
    createBoard,
    cloneBoard,
    getTopPositions,
    getValidMoves,
    checkWinAt,
    getWinningCells,
    isBoardFull,
    evaluateBoard,
    checkImmediateMove,
    chooseMove,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.Connect4AI = api;
  }
})(typeof self !== "undefined" ? self : globalThis);
