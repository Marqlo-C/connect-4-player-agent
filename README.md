# Connect 4 Player Agents

Adversarial search and Monte Carlo agents for Connect 4 — playable live in the browser or locally in Python (Pygame GUI, console, and headless benchmarks).

**Try it live:** [connect4.marqlott.dev](https://connect4.marqlott.dev) — interactive browser port of the Python engine with live column evaluation bars, node counts, and alpha-beta pruning cutoffs.

![Connect 4 AI Lab — Play vs Alpha-Beta (depth 5)](docs/screenshots/preview-play.png)

<details>
<summary><strong>More screenshots</strong> — AI vs. AI (Monte Carlo rollouts) &amp; Mobile view</summary>

<br />

**AI vs. AI — Alpha-Beta vs. Monte Carlo (1,001 rollouts)**
![Connect 4 AI Lab — Alpha-Beta vs Monte Carlo](docs/screenshots/preview-ai-vs-ai.png)

**Mobile view**
<p align="center">
  <img src="docs/screenshots/preview-mobile.png" alt="Connect 4 AI Lab — Mobile view" width="320" />
</p>

</details>

---

## Quick Start

Requires **Python 3.9+**.

```bash
python -m pip install numpy pygame
```

Play locally in the Pygame GUI (defaults to `humanGUI` vs `humanGUI` on a 6×7 board):

```bash
python game_launcher.py
```

Play against Alpha-Beta in the GUI:

```bash
python game_launcher.py -p1 humanGUI -p2 alphaBetaAI
```

Run a headless AI vs. AI match:

```bash
python game_launcher.py -p1 alphaBetaAI -p2 monteCarloAI -visualize False -verbose False
```

Play in the terminal (no GUI):

```bash
python game_launcher.py -p1 humanConsole -p2 alphaBetaAI -visualize False -verbose True
```

---

## Agents

| Agent | Strategy | Details |
| :--- | :--- | :--- |
| `alphaBetaAI` | Alpha-Beta pruning | Depth 5, center-first move ordering `[3, 2, 4, 1, 5, 0, 6]`, 1-ply forced win/block check, 4-cell window heuristic (`+100` / `-80` / `+3` center). |
| `minimaxAI` | Minimax search | Depth 3, same 1-ply win/block check and 4-cell window heuristic without pruning. |
| `monteCarloAI` | Random playouts | Runs 1,001 random game simulations per turn (`+1` win, `-1` loss) and picks the highest net-scoring column. |
| `randomAI` | Uniform random | Picks a random legal column. |
| `stupidAI` | Baseline | Picks the first legal column in the fixed order `[3, 2, 1, 5, 6, 0]`. |
| `humanGUI` | Human (Pygame) | Click any column in the Pygame window. |
| `humanConsole` | Human (CLI) | Enter a column index (`0`–`6`) in the terminal. |

---

## CLI Options

All options are passed to `game_launcher.py`:

| Flag | Default | Description |
| :--- | :--- | :--- |
| `-p1`, `-p2` | `humanGUI` | Player 1 and Player 2 agent names (see table above). |
| `-w`, `-l` | `6`, `7` | Board rows and columns. |
| `-seed` | `0` | Random seed for stochastic agents. |
| `-visualize` | `True` | Show Pygame GUI (`True` or `False`). |
| `-verbose` | `True` | Print board state to stdout (`True` or `False`). |
| `-limit_players` | `1,2` | Comma-separated player numbers to time-limit per move. |
| `-time_limit` | `1.0,1.0` | Comma-separated per-move time limits in seconds. |
| `-cvd_mode` | `False` | Enable color-vision deficiency palette (`True` or `False`). |
| `-print_time_logs` | `False` | Print per-turn timing diagnostics (see Caveats). |

**Per-turn time limits:** Selected players run inside a killable thread (`thread.py`). If a player exceeds its limit, the thread is terminated and the engine substitutes a legal random move.

---

## Benchmarks & Diagnostics

Run the 20-game benchmark suite (`alphaBetaAI` vs. `randomAI` and `monteCarloAI`, 5 games first + 5 games second each, 3.0s turn limit, scored out of 20 pts):

```bash
python matchup_visualizer.py
```

Inspect the 4-cell window heuristic breakdown (horizontal, vertical, diagonals, center control) on a mock board:

```bash
python eval_diagnostics.py
```

---

## Adding a Custom Agent

1. Subclass `connect4Player` in `marqlo_players_final_ver.py` (or a new module).
2. Implement `play(self, env, move_dict)` and write your chosen column index to `move_dict["move"]`.
3. Register the class in the `agents` dict in `game_launcher.py`.

`env` is a deep-copied game state so you can simulate freely; legal columns are those where `env.topPosition[col] >= 0`.

---

## Caveats

- Boolean CLI flags (`-visualize`, `-verbose`, `-cvd_mode`) are parsed against the literal strings `True` and `False`.
- `-print_time_logs` is forwarded as a raw string in `game_launcher.py`, so any non-empty value (including `"False"`) evaluates as truthy in Python.
- Pygame drawing constants assume the standard 6×7 board size.

---

## Attribution

The Pygame rendering code in `connect4.py` adapts Connect 4 visualization code used with permission from [Keith Galli](https://github.com/KeithGalli/Connect4-Python).
