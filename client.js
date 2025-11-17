// client.js
const socket = io(); // Terhubung ke server

// Elemen UI
const boardDiv = document.getElementById("board");
const statusDiv = document.getElementById("status");
const findGameBtn = document.getElementById("findGameBtn");
const nameInput = document.getElementById("nameInput");
const playerInfoDiv = document.getElementById("playerInfo");
const playAgainBtn = document.getElementById("playAgainBtn");

// Status Game
let mySymbol = null;
let currentRoom = null;
let myTurn = false;
let myName = "";

// 1. Mengirim Event ke Server

// Saat tombol "Cari Lawan" diklik
findGameBtn.addEventListener("click", () => {
  myName = nameInput.value;
  if (!myName) {
    alert("Harap masukkan nama Anda!");
    return;
  }

  socket.emit("findGame", { name: myName });
  statusDiv.textContent = "Mencari pemain lain...";
  findGameBtn.disabled = true;
  nameInput.disabled = true;
});

// Saat tombol "Main Lagi" diklik
playAgainBtn.addEventListener("click", () => {
  socket.emit("requestRematch", { roomName: currentRoom });
  statusDiv.textContent = "Menunggu lawan untuk main lagi...";
  playAgainBtn.disabled = true;
});

// Fungsi untuk menangani klik pada papan
function handleCellClick(index) {
  if (myTurn) {
    socket.emit("makeMove", { roomName: currentRoom, index: index });
  }
}

// 2. Mendengarkan Event dari Server

// Server: Menunggu pemain
socket.on("waitingForPlayer", () => {
  statusDiv.textContent = "Menunggu pemain lain untuk bergabung...";
});

socket.on("gameStart", (data) => {
  currentRoom = data.room;
  mySymbol = data.players.find((p) => p.id === socket.id).symbol;
  myTurn = mySymbol === data.turn;

  statusDiv.textContent = `Anda bermain sebagai ${mySymbol}.`;

  updateStatusText(data.turn, data.players);

  findGameBtn.style.display = "none";
  nameInput.style.display = "none";
  playerInfoDiv.style.display = "flex";

  renderPlayerInfo(data.players, data.turn);
  renderBoard(data.board);
});

// Server: Update papan
socket.on("boardUpdate", (data) => {
  renderBoard(data.board);
  myTurn = mySymbol === data.turn;

  updateStatusText(data.turn, data.players);
  renderPlayerInfo(data.players, data.turn);
});

// Server: Error langkah
socket.on("errorMove", (message) => {
  alert(message);
});

// Server: Game berakhir
socket.on("gameEnd", (data) => {
  myTurn = false;
  if (data.winnerSymbol === "Draw") {
    statusDiv.textContent = "Permainan Berakhir: SERI!";
  } else {
    statusDiv.textContent = `Permainan Berakhir! Pemenang: ${data.winnerName}`;
  }

  // Update skor di UI
  renderPlayerInfo(data.players, null); // 'null' berarti tidak ada giliran aktif

  // Tampilkan tombol "Main Lagi"
  playAgainBtn.style.display = "block";
  playAgainBtn.disabled = false;
});

// Server: Rematch siap
socket.on("rematchReady", (data) => {
  myTurn = mySymbol === data.turn;

  updateStatusText(data.turn, data.players);

  renderPlayerInfo(data.players, data.turn);
  renderBoard(data.board);
  playAgainBtn.style.display = "none";
});

// Server: Lawan terputus
socket.on("opponentLeft", (message) => {
  statusDiv.textContent = message;
  myTurn = false;
  currentRoom = null;
  boardDiv.innerHTML = ""; // Kosongkan papan
  playerInfoDiv.style.display = "none"; // Sembunyikan info pemain
  playAgainBtn.style.display = "none"; // Sembunyikan tombol main lagi

  findGameBtn.style.display = "block"; // Tampilkan tombol cari
  findGameBtn.disabled = false;
  nameInput.style.display = "block"; // Tampilkan input nama
  nameInput.disabled = false;
});

// --- 3. Fungsi Render (Tampilan) ---

function renderBoard(boardData) {
  boardDiv.innerHTML = ""; // Kosongkan papan
  boardData.forEach((symbol, index) => {
    const cell = document.createElement("div");
    cell.classList.add("cell");
    cell.textContent = symbol;
    cell.dataset.index = index;

    if (symbol === "X") {
      cell.classList.add("x");
    } else if (symbol === "O") {
      cell.classList.add("o");
    }

    if (symbol === null) {
      cell.addEventListener("click", () => handleCellClick(index));
    }

    boardDiv.appendChild(cell);
  });
}

// Fungsi untuk update status giliran
function updateStatusText(turnSymbol, players) {
  if (myTurn) {
    statusDiv.textContent = "Giliran Anda!";
  } else {
    // Cari nama pemain yang gilirannya
    const opponent = players.find((p) => p.symbol === turnSymbol);
    const opponentName = opponent ? opponent.name : turnSymbol; // Fallback jika nama tidak ditemukan

    statusDiv.textContent = `Menunggu giliran ${opponentName}...`;
  }
}

// Fungsi untuk render nama dan skor pemain
function renderPlayerInfo(players, turn) {
  const [playerX, playerO] = players;

  const playerXName = playerX.id === socket.id ? `${playerX.name}` : playerX.name;
  const playerOName = playerO.id === socket.id ? `${playerO.name}` : playerO.name;

  const playerXActiveClass = turn === "X" ? "active" : "";
  const playerOActiveClass = turn === "O" ? "active" : "";

  playerInfoDiv.innerHTML = `
  <div class="player-card ${playerXActiveClass}">
   <h3>${playerXName} <span class="symbol-x">(X)</span></h3>
   <div class="score">${playerX.score}</div>
  </div>
  <div class="player-card ${playerOActiveClass}">
   <h3>${playerOName} <span class="symbol-o">(O)</span></h3>
   <div class="score">${playerO.score}</div>
  </div>
 `;
}
