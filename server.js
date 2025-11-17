// server.js
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Menyimpan status semua game
let games = {};

// Fungsi helper: Membuat game baru
function createGame(player1Data, roomName) {
  return {
    room: roomName,
    players: [
      { id: player1Data.id, name: player1Data.name, score: 0, symbol: "X" }, // Pemain 1 (X)
      { id: null, name: null, score: 0, symbol: "O" }, // Pemain 2 (O)
    ],
    board: Array(9).fill(null),
    turn: "X", // 'X' selalu mulai di game pertama
    starter: "X", // Melacak giliran awal
    rematchVotes: [], // Melacak vote "Main Lagi"
  };
}

// File statis (HTML, CSS, JS)
app.get("/", (req, res) => {
  res.sendFile(__dirname + "/index.html");
});
app.get("/style.css", (req, res) => {
  res.sendFile(__dirname + "/style.css");
});
app.get("/client.js", (req, res) => {
  res.sendFile(__dirname + "/client.js");
});

// Saat klien terhubung
io.on("connection", (socket) => {
  console.log("Pemain terhubung:", socket.id);

  // 1. Pemain mencari game
  socket.on("findGame", (data) => {
    let availableRoom = null;

    // Cari room yang menunggu (size === 1)
    for (const [room, sockets] of io.sockets.adapter.rooms.entries()) {
      if (room.startsWith("game-") && sockets.size === 1) {
        availableRoom = room;
        break;
      }
    }

    if (availableRoom) {
      // 2. Gabung ke room yang ada
      socket.join(availableRoom);
      const game = games[availableRoom];

      // Atur pemain kedua
      game.players[1].id = socket.id;
      game.players[1].name = data.name;

      // Kirim event "gameStart" ke kedua pemain
      io.to(availableRoom).emit("gameStart", {
        room: availableRoom,
        players: game.players,
        board: game.board,
        turn: game.turn,
      });
      console.log(`Game dimulai di ${availableRoom} antara ${game.players[0].name} dan ${game.players[1].name}`);
    } else {
      // 3. Buat room baru
      const roomName = `game-${socket.id}`;
      socket.join(roomName);
      games[roomName] = createGame({ id: socket.id, name: data.name }, roomName);

      // Beri tahu pemain untuk menunggu
      socket.emit("waitingForPlayer");
      console.log(`Pemain ${socket.id} (${data.name}) membuat room ${roomName}`);
    }
  });

  // 4. Pemain melakukan langkah
  socket.on("makeMove", (data) => {
    const { roomName, index } = data;
    const game = games[roomName];

    if (!game) return;

    const player = game.players.find((p) => p.id === socket.id);
    if (!player) return;

    // Validasi 1: Giliran pemain?
    if (player.symbol !== game.turn) {
      return socket.emit("errorMove", "Bukan giliranmu!");
    }
    // Validasi 2: Kotak sudah terisi?
    if (game.board[index] !== null) {
      return socket.emit("errorMove", "Kotak sudah terisi!");
    }

    // Lakukan langkah
    game.board[index] = player.symbol;
    game.turn = player.symbol === "X" ? "O" : "X"; // Ganti giliran

    // 5. Broadcast pembaruan papan
    io.to(roomName).emit("boardUpdate", {
      board: game.board,
      turn: game.turn,
      players: game.players, // Kirim status pemain
    });

    // 6. Cek Pemenang
    const winnerSymbol = checkWinner(game.board);
    if (winnerSymbol) {
      // Update skor
      const winner = game.players.find((p) => p.symbol === winnerSymbol);
      winner.score++;

      io.to(roomName).emit("gameEnd", {
        winnerSymbol: winnerSymbol,
        winnerName: winner.name,
        players: game.players, // Kirim data pemain (skor baru)
      });
    } else if (game.board.every((cell) => cell !== null)) {
      // Cek Seri
      io.to(roomName).emit("gameEnd", {
        winnerSymbol: "Draw",
        players: game.players, // Kirim data pemain
      });
    }
  });

  // 7. Pemain meminta "Main Lagi"
  socket.on("requestRematch", (data) => {
    const { roomName } = data;
    const game = games[roomName];

    if (!game) return;

    // Catat vote
    if (!game.rematchVotes.includes(socket.id)) {
      game.rematchVotes.push(socket.id);
    }

    // Cek jika 2 pemain setuju
    if (game.rematchVotes.length === 2) {
      // Reset game
      game.board = Array(9).fill(null);
      game.rematchVotes = [];
      // Ganti giliran awal
      game.starter = game.starter === "X" ? "O" : "X";
      game.turn = game.starter;

      // Kirim status game baru
      io.to(roomName).emit("rematchReady", {
        board: game.board,
        turn: game.turn,
        players: game.players, // Kirim data pemain
      });
    }
  });

  // 8. Pemain terputus
  socket.on("disconnect", () => {
    console.log("Pemain terputus:", socket.id);

    // Cari game di mana pemain ini berada
    let roomName = null;
    let game = null;

    for (const [key, value] of Object.entries(games)) {
      if (value.players.some((p) => p.id === socket.id)) {
        roomName = key;
        game = value;
        break;
      }
    }

    // Jika pemain ada di dalam game, beri tahu lawannya dan hapus game
    if (roomName && game) {
      io.to(roomName).emit("opponentLeft", "Lawan Anda telah keluar. Anda bisa mencari game baru.");
      delete games[roomName];
      console.log(`Game ${roomName} dihapus karena pemain keluar.`);
    }
  });
});

// Fungsi untuk mengecek pemenang
function checkWinner(board) {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8], // Horizontal
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8], // Vertikal
    [0, 4, 8],
    [2, 4, 6], // Diagonal
  ];
  for (let line of lines) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a]; // 'X' atau 'O'
    }
  }
  return null; // Tidak ada pemenang
}

server.listen(3000, () => {
  console.log("Server berjalan di http://localhost:3000");
});
