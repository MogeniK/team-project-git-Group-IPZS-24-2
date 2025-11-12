const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function winner(board) {
  for (const [a, b, c] of LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return null;
}

function availableMoves(board) {
  return board.map((v, i) => (v ? null : i)).filter((x) => x !== null);
}

function isFull(board) {
  return board.every((v) => v !== null);
}

function minimax(board, ai, human, depth = 0) {
  const w = winner(board);
  if (w === ai) return { score: 10 - depth };
  if (w === human) return { score: depth - 10 };
  if (isFull(board)) return { score: 0 };

  const moves = availableMoves(board).map((move) => {
    const next = board.slice();
    const turn = board.filter(Boolean).length % 2 === 0 ? "X" : "O";
    next[move] = turn;
    const result = minimax(next, ai, human, depth + 1);
    return { move, score: result.score };
  });

  const aiTurn = board.filter(Boolean).length % 2 === 0 ? "X" === ai : "O" === ai;
  const bestScore = aiTurn
    ? Math.max(...moves.map((m) => m.score))
    : Math.min(...moves.map((m) => m.score));
  const bestMoves = moves.filter((m) => m.score === bestScore);
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

// ----------- Серверна логіка -----------
io.on("connection", (socket) => {
  let board = Array(9).fill(null);
  const human = "X";
  const ai = "O";
  let difficulty = "hard"; // за замовчуванням

  socket.emit("state", { board, turn: "X", difficulty });

  socket.on("setDifficulty", (level) => {
    difficulty = level;
    board = Array(9).fill(null);
    socket.emit("state", { board, turn: "X", difficulty });
  });

  socket.on("move", (i) => {
    if (board[i] || winner(board)) return;
    board[i] = human;
    io.emit("state", { board, turn: "O", difficulty });

    if (winner(board) || isFull(board)) return io.emit("end", { winner: winner(board) });

    const moves = availableMoves(board);
    let aiMoveIndex;

    // 🧠 Вибір ходу залежно від складності
    if (difficulty === "easy") {
      // Рандом
      aiMoveIndex = moves[Math.floor(Math.random() * moves.length)];
    } else if (difficulty === "medium") {
      // 50/50 випадковість
      if (Math.random() < 0.5) {
        aiMoveIndex = moves[Math.floor(Math.random() * moves.length)];
      } else {
        aiMoveIndex = minimax(board, ai, human).move;
      }
    } else {
      // Hard (мінімакс)
      aiMoveIndex = minimax(board, ai, human).move;
    }

    board[aiMoveIndex] = ai;
    io.emit("state", { board, turn: "X", difficulty });

    const w = winner(board);
    if (w || isFull(board)) io.emit("end", { winner: w });
  });

  socket.on("reset", () => {
    board = Array(9).fill(null);
    io.emit("state", { board, turn: "X", difficulty });
  });
});

server.listen(3000, () => console.log("🎮 Гра доступна на http://localhost:3000"));
