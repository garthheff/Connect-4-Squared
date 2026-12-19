const META_ROWS = 6
const META_COLS = 7
const ROWS = 6
const COLS = 7

const EMPTY = 0
const HUMAN = 1
const AI = 2

const OWN_NONE = 0
const OWN_HUMAN = 1
const OWN_AI = 2

let minis
let current
let gameOver
let aiThinking
let selectedTile
let overlayOpen
let overlayTile
let difficulty
let aiTimer = null
let feedbackTimer = null
let switchBannerTimer = null
let lastMoveTile
let previousMoveTile
let selectionNotice
let selectionIsSwitch
let moveNumber = 0
let lastBoardByPlayer = { 1: null, 2: null }
let latestDisc = null
let gameMode = "board"
let activeBoard = null
let boardChooser = HUMAN
let boardZoom = null
let boardZoomFrame = null
let boardSelectionTimer = null
let winningMetaTiles = new Set()
const online = window.onlineGame

const metaEl = document.getElementById("meta")
const overlayEl = document.getElementById("overlay")
const bigEl = document.getElementById("bigBoard")
const statusEl = document.getElementById("status")
const modalTitleEl = document.getElementById("modalTitle")
const modalSubEl = document.getElementById("modalSub")
const panelEl = document.getElementById("panel")
const difficultyEl = document.getElementById("difficulty")
const modeEl = document.getElementById("gameMode")
const timeEl = document.getElementById("timeLimit")
const handicapEl = document.getElementById("handicap")
const handicapControl = document.getElementById("handicapControl")
try {
  const saved = localStorage.getItem("connect4-handicap")
  if ([...handicapEl.options].some(option => option.value === saved)) handicapEl.value = saved
} catch {}
const clock = createMatchClock()
const clockDisplays = [1, 2].map(p => [
  document.getElementById("clock" + p), document.getElementById("miniClock" + p)
])
const resultDelay = 1050
let limit = 0
let clockTimer = null
let matchId = 0
let pendingMove = false
let pausedClock = null
let localTime = timeEl.value
const miniResultEl = document.getElementById("miniResult")
const miniResultIconEl = document.getElementById("miniResultIcon")
const miniResultTextEl = document.getElementById("miniResultText")
const boardSwitchBannerEl = document.getElementById("boardSwitchBanner")

const fx = window.createFx({
  canvas: document.getElementById("fxCanvas"),
  banner: document.getElementById("resultBanner"),
  bannerText: document.getElementById("resultText"),
  panel: panelEl
})

function idxToRC(i) {
  return { r: Math.floor(i / META_COLS), c: i % META_COLS }
}

function rcToIdx(r, c) {
  return r * META_COLS + c
}

function cloneGrid(g) {
  return g.map(row => row.slice())
}

function makeMini() {
  return {
    grid: Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY)),
    owner: OWN_NONE,
    locked: false,
    playable: false
  }
}

function playerName(player) {
  if (player === (online.active ? online.player : HUMAN)) return "You"
  return online.active ? "Friend" : "Computer"
}

function boardName(i) {
  const { r, c } = idxToRC(i)
  return String.fromCharCode(65 + c) + (r + 1)
}

function isGuest() {
  return online.active && online.player === AI
}

function formatTime(seconds) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
}

function showClocks(snapshot = clock.read()) {
  document.getElementById("miniClocks").hidden = !limit
  clockDisplays.forEach(([main, mini], i) => {
    main.hidden = !limit
    if (!limit) return
    const seconds = Math.ceil(snapshot.remaining[i] / 1000)
    const value = formatTime(seconds)
    const name = playerName(i + 1)
    const active = !gameOver && current === i + 1 && (!online.active || online.connected)
    for (const display of [main, mini]) {
      const text = display === main ? value : name + " " + value
      if (display.textContent !== text) display.textContent = text
      display.classList.toggle("running", active && !snapshot.delay)
      display.classList.toggle("urgent", seconds <= 10 && (active || !seconds))
    }
  })
}

function sendClock() {
  if (limit && online.active && !isGuest() && online.connected) {
    online.send({ type: "clock", id: matchId, n: moveNumber, ...clock.read() })
  }
}

function finishOnTime() {
  if (gameOver) return
  clock.stop()
  clearInterval(clockTimer)
  clearTimeout(aiTimer)
  aiThinking = pendingMove = false
  gameOver = true
  closeOverlay()
  const lost = playerName(current) === "You"
  const winner = current === HUMAN ? AI : HUMAN
  setStatus(lost ? playerName(winner) + " wins!" : "You win!",
    lost ? "You ran out of time." : playerName(current) + " ran out of time.")
  document.documentElement.style.setProperty("--active", "var(--p" + winner + ")")
  showClocks()
  if (lost) fx.showLose("TIME’S UP")
  else fx.showWin(5000)
}

function tickClock() {
  if (!limit || gameOver || pausedClock) return
  const snapshot = clock.read()
  if (!isGuest() && snapshot.remaining[current - 1] <= 0) {
    finishOnTime()
    sendClock()
  } else showClocks(snapshot)
}

function resetClock() {
  clearInterval(clockTimer)
  limit = Number(timeEl.value) * 1000
  pendingMove = false
  pausedClock = null
  handicapControl.hidden = !limit || online.active
  if (!handicapControl.hidden) {
    for (const option of handicapEl.options) {
      if (option.value === "1") continue
      option.textContent = option.value + "× · " + formatTime(limit / 1000 / Number(option.value))
    }
  }
  const opponentTime = online.active ? limit : limit / Number(handicapEl.value)
  clock.load([limit, opponentTime])
  if (limit) {
    if (online.active && !online.connected) pausedClock = clock.read()
    else if (!isGuest()) clock.run(current)
    clockTimer = setInterval(tickClock, 100)
  }
  showClocks()
}

function setStatus(text, detail) {
  const yours = playerName(current) === "You"
  const waiting = online.active && !online.connected
  document.documentElement.style.setProperty("--active", "var(--p" + current + ")")
  document.getElementById("reset").disabled = waiting || (online.active && online.player !== HUMAN)
  document.getElementById("level").hidden = online.active
  document.getElementById("onlineLabel").textContent = online.active ? "Connection" : "Online friend"
  modeEl.disabled = online.active && (online.player !== HUMAN || waiting)
  timeEl.disabled = modeEl.disabled
  difficultyEl.disabled = online.active
  if (gameOver && !text) return
  let title = yours ? "Your turn" : online.active ? "Friend’s turn" : "Computer’s turn"
  let hint = activeBoard !== null ? "Continue on board " + boardName(activeBoard) + "."
    : yours ? "Choose a highlighted board." : "Choosing a board…"
  if (waiting) {
    title = "Play paused"
    hint = "Open Connection to check the link."
  } else if (aiThinking && activeBoard !== null) {
    hint = "Thinking on board " + boardName(activeBoard) + "…"
  }
  statusEl.textContent = text || title
  document.getElementById("hint").textContent = detail || hint
}

function newGame() {
  cancelBoardZoom()
  gameMode = modeEl.value
  activeBoard = null
  boardChooser = HUMAN
  latestDisc = null
  lastBoardByPlayer = { 1: null, 2: null }
  winningMetaTiles = new Set()
  if (aiTimer !== null) {
    clearTimeout(aiTimer)
    aiTimer = null
  }
  if (feedbackTimer !== null) {
    clearTimeout(feedbackTimer)
    feedbackTimer = null
  }
  if (switchBannerTimer !== null) {
    clearTimeout(switchBannerTimer)
    switchBannerTimer = null
  }
  difficulty = difficultyEl.value
  moveNumber = 0
  minis = Array.from({ length: META_ROWS * META_COLS }, makeMini)

  for (let c = 0; c < META_COLS; c++) {
    minis[rcToIdx(META_ROWS - 1, c)].playable = true
  }

  current = HUMAN
  gameOver = false
  aiThinking = false
  selectedTile = null
  overlayOpen = false
  overlayTile = selectedTile
  lastMoveTile = null
  previousMoveTile = null
  selectionNotice = "Choose any highlighted board"
  selectionIsSwitch = false

  document.querySelector(".wrap").inert = false
  document.querySelector(".top").inert = false
  overlayEl.classList.remove("open")
  overlayEl.setAttribute("aria-hidden", "true")
  panelEl.classList.remove("flipLose")
  miniResultEl.className = "miniResult"
  boardSwitchBannerEl.className = "boardSwitchBanner"
  fx.stop()

  resetClock()
  renderAll()
  setStatus()
}

function isMetaPlayable(i) {
  const m = minis[i]
  return m.playable && !m.locked && m.owner === OWN_NONE && (gameMode !== "board" || activeBoard === null || activeBoard === i)
}

function unlockAboveIfAny(i) {
  const rc = idxToRC(i)
  const aboveR = rc.r - 1
  if (aboveR < 0) return
  const aboveIdx = rcToIdx(aboveR, rc.c)
  const above = minis[aboveIdx]
  if (above.owner === OWN_NONE && !above.locked) above.playable = true
}

function lowestEmptyRow(g, col) {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (g[r][col] === EMPTY) return r
  }
  return -1
}

function isDrawMini(g) {
  for (let c = 0; c < COLS; c++) {
    if (g[0][c] === EMPTY) return false
  }
  return true
}

function countDirMini(g, r, c, dr, dc, p) {
  let n = 0
  let rr = r + dr
  let cc = c + dc
  while (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && g[rr][cc] === p) {
    n += 1
    rr += dr
    cc += dc
  }
  return n
}

function isWinMini(g, r, c, p) {
  const dirs = [[0,1],[1,0],[1,1],[1,-1]]
  for (const d of dirs) {
    const dr = d[0]
    const dc = d[1]
    const a = countDirMini(g, r, c, dr, dc, p)
    const b = countDirMini(g, r, c, -dr, -dc, p)
    if (1 + a + b >= 4) return true
  }
  return false
}

function ownersMatrixWithOverride(tileIndex, ownerOverride) {
  const m = Array.from({ length: META_ROWS }, () => Array(META_COLS).fill(OWN_NONE))
  for (let r = 0; r < META_ROWS; r++) {
    for (let c = 0; c < META_COLS; c++) {
      m[r][c] = minis[rcToIdx(r, c)].owner
    }
  }
  if (tileIndex !== null && ownerOverride !== null) {
    const rc = idxToRC(tileIndex)
    m[rc.r][rc.c] = ownerOverride
  }
  return m
}

function countDirMeta(m, r, c, dr, dc, owner) {
  let n = 0
  let rr = r + dr
  let cc = c + dc
  while (rr >= 0 && rr < META_ROWS && cc >= 0 && cc < META_COLS && m[rr][cc] === owner) {
    n += 1
    rr += dr
    cc += dc
  }
  return n
}

function isWinMeta(m, r, c, owner) {
  const dirs = [[0,1],[1,0],[1,1],[1,-1]]
  for (const d of dirs) {
    const dr = d[0]
    const dc = d[1]
    const a = countDirMeta(m, r, c, dr, dc, owner)
    const b = countDirMeta(m, r, c, -dr, -dc, owner)
    if (1 + a + b >= 4) return true
  }
  return false
}

function resetMini(mini) {
  mini.grid = Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY))
}

function endMetaWin(owner) {
  gameOver = true
  const won = playerName(owner) === "You"
  setStatus(won ? "You win!" : playerName(owner) + " wins!", "Four boards in a row.")
  if (won) fx.showWin(5000)
  else fx.showLose()
}

function finalizeMiniWin(tileIndex, owner) {
  const mini = minis[tileIndex]
  mini.winningCells = findWinningMiniCells(mini.grid, owner)
  mini.owner = owner
  mini.locked = true
  mini.playable = false

  unlockAboveIfAny(tileIndex)

  const m = ownersMatrixWithOverride(null, null)
  const rc = idxToRC(tileIndex)
  if (isWinMeta(m, rc.r, rc.c, owner)) {
    winningMetaTiles = findWinningMetaTiles(m, rc.r, rc.c, owner)
    endMetaWin(owner)
  } else if (minis.every(board => board.owner !== OWN_NONE)) {
    gameOver = true
    setStatus("It’s a draw", "All 42 boards have been claimed.")
  }
}

function findWinningMiniCells(grid, player) {
  const cells = new Set()
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const endR = r + 3 * dr
        const endC = c + 3 * dc
        if (endR < 0 || endR >= ROWS || endC < 0 || endC >= COLS) continue
        if ([0, 1, 2, 3].every(k => grid[r + k * dr][c + k * dc] === player)) {
          for (let k = 0; k < 4; k++) cells.add((r + k * dr) * COLS + c + k * dc)
        }
      }
    }
  }
  return cells
}

function findWinningMetaTiles(matrix, row, col, owner) {
  const winners = new Set()
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [rcToIdx(row, col)]
    for (const sign of [-1, 1]) {
      let r = row + dr * sign
      let c = col + dc * sign
      while (r >= 0 && r < META_ROWS && c >= 0 && c < META_COLS && matrix[r][c] === owner) {
        line.push(rcToIdx(r, c))
        r += dr * sign
        c += dc * sign
      }
    }
    if (line.length >= 4) for (const tile of line) winners.add(tile)
  }
  return winners
}

function openOverlay(i, opponentMove = false) {
  if (gameOver || (!isMetaPlayable(i) && minis[i].owner === OWN_NONE)) return
  if (feedbackTimer !== null) {
    clearTimeout(feedbackTimer)
    feedbackTimer = null
    miniResultEl.className = "miniResult"
  }
  cancelBoardZoom()
  clearTimeout(switchBannerTimer)
  boardSwitchBannerEl.className = "boardSwitchBanner"
  const claimed = minis[i].owner !== OWN_NONE
  const showPick = !limit && opponentMove && !claimed && i !== lastMoveTile
  const chooser = opponentMove ? playerName(current) : "You"
  selectionIsSwitch = !claimed && lastMoveTile !== null && i !== lastMoveTile
  selectionNotice = selectionIsSwitch ? `${chooser} switched boards · ${boardName(lastMoveTile)} → ${boardName(i)}` : ""
  overlayOpen = true
  overlayTile = selectedTile = i
  document.querySelector(".wrap").inert = true
  document.querySelector(".top").inert = true
  overlayEl.classList.add("open")
  overlayEl.setAttribute("aria-hidden", "false")
  renderAll()
  if (showPick) {
    overlayEl.dataset.selection = `${chooser} selected board ${boardName(i)}`
    overlayEl.classList.add("choosingBoard")
    metaEl.children[i].classList.add("boardPickSpotlight")
    boardSelectionTimer = setTimeout(revealBoard, 2500)
  } else {
    if (selectionIsSwitch) showBoardSwitchBanner(selectionNotice)
    document.getElementById("closeOverlay").focus({preventScroll:true})
  }
}

function revealBoard() {
  const i = overlayTile
  cancelBoardZoom()
  if (!overlayOpen) return
  animateBoardZoom(metaEl.children[i].getBoundingClientRect())
  if (selectionIsSwitch) showBoardSwitchBanner(selectionNotice)
  document.getElementById("closeOverlay").focus({preventScroll:true})
  if (minis[i].owner !== OWN_NONE) showMiniResult(minis[i].owner)
  else if (latestDisc?.tile === i && minis[i].grid[latestDisc.row][latestDisc.col] === EMPTY) showMiniResult(null, true)
}

function cancelBoardZoom() {
  if (boardSelectionTimer !== null) clearTimeout(boardSelectionTimer)
  boardSelectionTimer = null
  overlayEl.classList.remove("choosingBoard")
  metaEl.querySelectorAll(".boardPickSpotlight").forEach(tile => tile.classList.remove("boardPickSpotlight"))
  if (boardZoomFrame !== null) cancelAnimationFrame(boardZoomFrame)
  boardZoomFrame = null
  if (boardZoom) boardZoom.cancel()
  boardZoom = null
}

function animateBoardZoom(source) {
  cancelBoardZoom()
  // Wait for responsive board sizing before measuring the destination.
  boardZoomFrame = requestAnimationFrame(() => {
    boardZoomFrame = null
    if (!overlayOpen) return
    const modal = overlayEl.querySelector(".modal")
    if (typeof modal.animate !== "function") return
    const target = modal.getBoundingClientRect()
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const dx = source.left + source.width / 2 - target.left - target.width / 2
    const dy = source.top + source.height / 2 - target.top - target.height / 2
    const origin = `translate(${dx}px, ${dy}px) scale(${source.width / target.width}, ${source.height / target.height})`
    boardZoom = modal.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
      { transform: origin, opacity: .65, outline: "5px solid #38bdf8", offset: 0 },
      { transform: origin, opacity: 1, outline: "5px solid #38bdf8", offset: .22 },
      { transform: "translate(0, 0) scale(1)", opacity: 1, outline: "0px solid transparent", offset: 1 }
    ], { duration: reduced ? 120 : 750, easing: "cubic-bezier(.22,1,.36,1)" })
  })
}

function closeOverlay() {
  cancelBoardZoom()
  clearTimeout(feedbackTimer)
  feedbackTimer = null
  miniResultEl.className = "miniResult"
  overlayOpen = false
  document.querySelector(".wrap").inert = false
  document.querySelector(".top").inert = false
  renderMeta()
  if (!gameOver) metaEl.children[overlayTile]?.focus({preventScroll:true})
  overlayEl.classList.remove("open")
  overlayEl.setAttribute("aria-hidden", "true")
  boardSwitchBannerEl.className = "boardSwitchBanner"
  if (switchBannerTimer !== null) {
    clearTimeout(switchBannerTimer)
    switchBannerTimer = null
  }
}

function showBoardSwitchBanner(message) {
  if (switchBannerTimer !== null) clearTimeout(switchBannerTimer)
  boardSwitchBannerEl.textContent = message
  boardSwitchBannerEl.className = "boardSwitchBanner show"
  switchBannerTimer = setTimeout(() => {
    boardSwitchBannerEl.className = "boardSwitchBanner"
    switchBannerTimer = null
  }, 1800)
}

function showMiniResult(owner, isDraw = false) {
  boardSwitchBannerEl.className = "boardSwitchBanner"
  if (switchBannerTimer !== null) {
    clearTimeout(switchBannerTimer)
    switchBannerTimer = null
  }
  miniResultEl.className = "miniResult show"
  if (isDraw) {
    miniResultEl.style.borderColor = ""
    miniResultIconEl.textContent = "↻"
    miniResultTextEl.textContent = "Draw — board reset"
  } else {
    miniResultIconEl.textContent = "✓"
    miniResultTextEl.textContent = playerName(owner) + " claimed " + boardName(overlayTile) + "!"
    miniResultEl.style.borderColor = "var(--p" + owner + ")"
  }

  feedbackTimer = setTimeout(() => {
    miniResultEl.className = "miniResult"
    feedbackTimer = null
    closeOverlay()
  }, resultDelay)
}

function applyMoveToMini(grid, col, player) {
  const row = lowestEmptyRow(grid, col)
  if (row === -1) return null
  const ng = cloneGrid(grid)
  ng[row][col] = player
  return { grid: ng, row }
}

function miniImmediateWinCols(grid, player) {
  const cols = []
  for (let c = 0; c < COLS; c++) {
    const applied = applyMoveToMini(grid, c, player)
    if (!applied) continue
    if (isWinMini(applied.grid, applied.row, c, player)) cols.push(c)
  }
  return cols
}

function validColsForMini(grid) {
  const cols = []
  for (let c = 0; c < COLS; c++) {
    if (grid[0][c] === EMPTY) cols.push(c)
  }
  return cols
}

function metaCenterScore(tileIndex) {
  const rc = idxToRC(tileIndex)
  const dc = Math.abs(rc.c - 3)
  const dr = Math.abs(rc.r - 2.5)
  return (7 - dc * 2) + (6 - dr)
}

function evaluateMove(tileIndex, col, player) {
  const mini = minis[tileIndex]
  if (!isMetaPlayable(tileIndex)) return -Infinity

  const applied = applyMoveToMini(mini.grid, col, player)
  if (!applied) return -Infinity

  let score = 0

  score += metaCenterScore(tileIndex) * 3
  score += (7 - Math.abs(col - 3)) * 2

  const winsNow = isWinMini(applied.grid, applied.row, col, player)
  if (winsNow) score += 2500

  const opp = player === AI ? HUMAN : AI
  const oppWins = miniImmediateWinCols(mini.grid, opp)
  if (oppWins.includes(col)) score += 220

  if (winsNow) {
    const owner = player === AI ? OWN_AI : OWN_HUMAN
    const m = ownersMatrixWithOverride(tileIndex, owner)
    const rc = idxToRC(tileIndex)
    if (isWinMeta(m, rc.r, rc.c, owner)) score += 1000000
  }

  return score
}

function validMetaMoves() {
  const moves = []
  for (let i = 0; i < minis.length; i++) {
    if (isMetaPlayable(i)) moves.push(i)
  }
  return moves
}

function legalMoves(state = minis, lockedBoard = activeBoard) {
  const moves = []
  for (let t = 0; t < state.length; t++) {
    const mini = state[t]
    if (gameMode === "board" && lockedBoard !== null && state[lockedBoard].owner === OWN_NONE && t !== lockedBoard) continue
    if (!mini.playable || mini.locked || mini.owner !== OWN_NONE) continue
    for (const c of validColsForMini(mini.grid)) moves.push({ t, c })
  }
  return moves
}

function ownersMatrixFor(state) {
  return Array.from({ length: META_ROWS }, (_, r) =>
    Array.from({ length: META_COLS }, (_, c) => state[rcToIdx(r, c)].owner)
  )
}

function simulateMove(state, move, player) {
  const next = state.slice()
  next[move.t] = { ...state[move.t] }
  const mini = next[move.t]
  const applied = applyMoveToMini(mini.grid, move.c, player)
  if (!applied) return null

  mini.grid = applied.grid
  let metaWinner = OWN_NONE
  if (isWinMini(mini.grid, applied.row, move.c, player)) {
    mini.owner = player === AI ? OWN_AI : OWN_HUMAN
    mini.locked = true
    mini.playable = false
    const rc = idxToRC(move.t)
    if (rc.r > 0) {
      const above = rcToIdx(rc.r - 1, rc.c)
      next[above] = { ...state[above], playable: true }
    }
    if (isWinMeta(ownersMatrixFor(next), rc.r, rc.c, mini.owner)) metaWinner = mini.owner
  } else if (isDrawMini(mini.grid)) {
    mini.grid = Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY))
  }
  return { state: next, metaWinner }
}

function scoreWindows(grid, rows, cols, aiPiece, humanPiece, weights) {
  let score = 0
  const directions = [[0, 1], [1, 0], [1, 1], [1, -1]]
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const [dr, dc] of directions) {
        const endR = r + dr * 3
        const endC = c + dc * 3
        if (endR < 0 || endR >= rows || endC < 0 || endC >= cols) continue
        let aiCount = 0
        let humanCount = 0
        for (let k = 0; k < 4; k++) {
          const value = grid[r + dr * k][c + dc * k]
          if (value === aiPiece) aiCount++
          if (value === humanPiece) humanCount++
        }
        if (!humanCount) score += weights[aiCount]
        if (!aiCount) score -= weights[humanCount] * 1.12
      }
    }
  }
  return score
}

function evaluateState(state) {
  const owners = ownersMatrixFor(state)
  let score = scoreWindows(owners, META_ROWS, META_COLS, OWN_AI, OWN_HUMAN, [0, 30, 220, 1800, 1000000])

  for (let i = 0; i < state.length; i++) {
    const mini = state[i]
    if (mini.owner === OWN_AI) score += 1100 + metaCenterScore(i) * 8
    if (mini.owner === OWN_HUMAN) score -= 1230 + metaCenterScore(i) * 8
    if (mini.owner !== OWN_NONE || !mini.playable) continue
    score += scoreWindows(mini.grid, ROWS, COLS, AI, HUMAN, [0, 2, 15, 130, 3000])
    for (let r = 0; r < ROWS; r++) {
      if (mini.grid[r][3] === AI) score += 4
      if (mini.grid[r][3] === HUMAN) score -= 4
    }
  }
  return score
}

function randomMove(moves) {
  return moves[Math.floor(Math.random() * moves.length)]
}

function chooseMediumMove(moves) {
  const ranked = moves.map(move => {
    const mini = minis[move.t]
    let score = evaluateMove(move.t, move.c, AI)
    if (miniImmediateWinCols(mini.grid, HUMAN).includes(move.c)) {
      score += 1800
      const rc = idxToRC(move.t)
      const threatenedOwners = ownersMatrixWithOverride(move.t, OWN_HUMAN)
      if (isWinMeta(threatenedOwners, rc.r, rc.c, OWN_HUMAN)) score += 500000
    }
    score += Math.random() * 80
    return { move, score }
  }).sort((a, b) => b.score - a.score)

  // Occasionally choose another good move so Medium stays beatable.
  const pool = ranked.slice(0, Math.min(3, ranked.length))
  return Math.random() < 0.82 ? ranked[0].move : randomMove(pool).move
}

function chooseHardMove(moves) {
  let bestScore = -Infinity
  let bestMoves = []

  for (const move of moves) {
    const result = simulateMove(minis, move, AI)
    if (!result) continue
    let score

    if (result.metaWinner === OWN_AI) {
      score = 100000000
    } else if (gameMode === "board" && result.state[move.t].owner === OWN_AI && boardChooser === HUMAN) {
      // The computer also opens the next board when the human picked this one.
      score = evaluateState(result.state)
    } else {
      const replies = legalMoves(result.state, move.t)
      let worstReply = Infinity
      for (const reply of replies) {
        const response = simulateMove(result.state, reply, HUMAN)
        if (!response) continue
        const replyScore = response.metaWinner === OWN_HUMAN
          ? -100000000
          : evaluateState(response.state)
        worstReply = Math.min(worstReply, replyScore)
      }
      score = worstReply === Infinity ? evaluateState(result.state) : worstReply
      score += metaCenterScore(move.t) * 0.01 + (7 - Math.abs(move.c - 3)) * 0.001
    }

    if (score > bestScore + 0.0001) {
      bestScore = score
      bestMoves = [move]
    } else if (Math.abs(score - bestScore) <= 0.0001) {
      bestMoves.push(move)
    }
  }
  return randomMove(bestMoves)
}

function aiChooseMove() {
  const moves = legalMoves()
  if (!moves.length) return null
  if (difficulty === "easy") return randomMove(moves)
  if (difficulty === "medium") return chooseMediumMove(moves)
  return chooseHardMove(moves)
}

function aiMove() {
  aiTimer = null
  if (gameOver) {
    aiThinking = false
    setStatus()
    renderAll()
    return
  }

  const metaMoves = validMetaMoves()
  if (!metaMoves.length) {
    aiThinking = false
    setStatus("No meta moves left")
    return
  }

  const pick = aiChooseMove()
  if (!pick) {
    aiThinking = false
    setStatus("No moves left")
    return
  }

  aiThinking = false
  current = AI
  selectedTile = pick.t
  openOverlay(pick.t, true)
  setStatus()
  playMove(pick.t, pick.c)
}

function playMove(tileIndex, col, remote = false) {
  if (gameOver || aiThinking) return
  if (!Number.isInteger(tileIndex) || tileIndex < 0 || tileIndex >= minis.length || !Number.isInteger(col) || col < 0 || col >= COLS) return
  if (online.active) {
    if (!online.connected) return
    const confirming = isGuest() && limit && remote && pendingMove
    if (!confirming && (current === online.player) === remote) return
  }
  if (!isMetaPlayable(tileIndex)) return

  const mini = minis[tileIndex]
  const row = lowestEmptyRow(mini.grid, col)
  if (row === -1) return
  const message = { type: "move", t: tileIndex, c: col, n: moveNumber, id: matchId }
  if (limit && isGuest() && !remote) {
    // Wait for the host's confirmation so a late move cannot override a timeout.
    if (!pendingMove && online.send(message)) {
      pendingMove = true
      renderOverlay()
    }
    return
  }
  // Use one timestamp for both the deadline check and the time charged.
  const stopped = limit && clock.stop()
  if (limit && !isGuest() && stopped.remaining[current - 1] <= 0) {
    tickClock()
    return
  }
  if (online.active && (!remote || (limit && !isGuest())) && !online.send(message)) {
    if (limit) clock.run(current, stopped.delay)
    return
  }
  pendingMove = false
  if (gameMode === "board" && activeBoard === null) activeBoard = tileIndex

  mini.grid[row][col] = current
  latestDisc = { tile: tileIndex, row, col }
  lastBoardByPlayer[current] = tileIndex
  moveNumber++
  previousMoveTile = lastMoveTile
  lastMoveTile = tileIndex

  let miniResult = null
  if (isWinMini(mini.grid, row, col, current)) {
    miniResult = current === HUMAN ? OWN_HUMAN : OWN_AI
    finalizeMiniWin(tileIndex, miniResult)
  } else if (isDrawMini(mini.grid)) {
    resetMini(mini)
    miniResult = "draw"
  }

  if (gameOver) {
    clearInterval(clockTimer)
    showClocks()
    sendClock()
    closeOverlay()
    return
  }
  current = current === HUMAN ? AI : HUMAN
  if (gameMode === "board" && mini.owner !== OWN_NONE) {
    activeBoard = null
    boardChooser = boardChooser === HUMAN ? AI : HUMAN
    current = boardChooser
  }
  aiThinking = !online.active && current === AI
  if (limit) {
    if (!isGuest()) clock.run(current, miniResult === null ? 0 : resultDelay)
    showClocks()
    sendClock()
  }
  setStatus()
  renderAll()

  if (miniResult !== null && boardSelectionTimer === null) showMiniResult(miniResult, miniResult === "draw")
  if (aiThinking) {
    aiTimer = setTimeout(aiMove, miniResult === null ? 420 : gameMode === "board" && activeBoard === null ? 1900 : 1100)
  }
}

function renderMeta() {
  for (const player of [HUMAN, AI]) {
    document.getElementById("score" + player).textContent = minis.filter(m => m.owner === player).length
    document.getElementById("name" + player).textContent = playerName(player)
  }
  metaEl.innerHTML = ""
  metaEl.classList.toggle("hasWinner", winningMetaTiles.size > 0)
  metaEl.classList.toggle("gameFinished", gameOver)

  for (let i = 0; i < minis.length; i++) {
    const m = minis[i]

    const tile = document.createElement("button")
    tile.className = "tile"
    tile.disabled = gameOver || (!isMetaPlayable(i) && !m.owner)
    tile.setAttribute("aria-label", "Board " + boardName(i) + (m.owner ? ", claimed by " + playerName(m.owner) : tile.disabled ? ", locked" : ", playable"))
    if (!m.owner && !isMetaPlayable(i)) {
      tile.classList.add("disabled")
      metaEl.appendChild(tile)
      continue
    }
    if (boardSelectionTimer !== null && i === selectedTile) tile.classList.add("boardPickSpotlight")
    if (winningMetaTiles.has(i)) {
      tile.classList.add("winningTile")
      tile.setAttribute("title", "Part of the winning four in a row")
    }

    if (i === selectedTile) tile.classList.add("selected")
    if (i === lastMoveTile) tile.classList.add("lastPlayed")
    if (i === previousMoveTile && i !== lastMoveTile) tile.classList.add("previousPlayed")
    if (m.owner !== OWN_NONE) tile.classList.add("owned")


    const miniBoard = document.createElement("div")
    miniBoard.className = "mini"

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = document.createElement("div")
        cell.className = "miniCell"

        const disc = document.createElement("div")
        disc.className = "miniDisc"
        if (latestDisc?.tile === i && latestDisc.row === r && latestDisc.col === c && m.grid[r][c] !== EMPTY) disc.classList.add("latestDisc")
        const v = m.grid[r][c]
        if (v === HUMAN) disc.classList.add("p1")
        if (v === AI) disc.classList.add("p2")

        cell.appendChild(disc)
        miniBoard.appendChild(cell)
      }
    }

    const wrap = document.createElement("div")
    wrap.className = "metaDiscWrap"

    const metaDisc = document.createElement("div")
    metaDisc.className = "metaDisc"
    if (m.owner === OWN_HUMAN) metaDisc.classList.add("p1")
    if (m.owner === OWN_AI) metaDisc.classList.add("p2")

    wrap.appendChild(metaDisc)

    if (!m.owner) tile.appendChild(miniBoard)
    tile.appendChild(wrap)

    if (i === lastMoveTile || (i === previousMoveTile && i !== lastMoveTile) || (overlayOpen && i === selectedTile && i !== lastMoveTile)) {
      const moveBadge = document.createElement("div")
      moveBadge.className = "moveBadge"
      if (overlayOpen && i === selectedTile && i !== lastMoveTile) {
        moveBadge.classList.add("chosen")
        moveBadge.textContent = "CHOSEN"
      } else if (i === lastMoveTile) {
        moveBadge.classList.add("latest")
        moveBadge.textContent = "LAST MOVE"
      } else if (i === previousMoveTile) {
        moveBadge.classList.add("previous")
        moveBadge.textContent = "PREVIOUS"
      }
      tile.appendChild(moveBadge)
    }

    tile.addEventListener("click", () => openOverlay(i))

    metaEl.appendChild(tile)
  }
}

function renderOverlay() {
  if (!overlayOpen) return

  const mini = minis[overlayTile]
  const localPlayer = online.active ? online.player : HUMAN
  const previousBoard = lastBoardByPlayer[localPlayer]
  const backButton = document.getElementById("backToMyBoard")
  const canReturn = previousBoard !== null && previousBoard !== overlayTile && isMetaPlayable(previousBoard) && !gameOver
  backButton.hidden = gameMode === "board"
  backButton.disabled = !canReturn
  if (previousBoard !== null) {
    const previous = idxToRC(previousBoard)
    backButton.textContent = "Previous board"
    backButton.title = canReturn ? `Return to your previous board: column ${previous.c + 1}, row ${previous.r + 1}` : "Already viewing your previous board, or it has been claimed"
  } else {
    backButton.textContent = "Previous board"
    backButton.title = "Play your first move to save a board"
  }

  modalTitleEl.textContent = "Board " + boardName(overlayTile)

  const inspecting = mini.owner !== OWN_NONE
  const turnIndicator = document.getElementById("turnIndicator")
  turnIndicator.className = "turnIndicator"
  if (inspecting || gameOver) {
    turnIndicator.textContent = inspecting ? "Viewing claimed board" : "Game over"
  } else if (online.active && !online.connected) {
    turnIndicator.textContent = "Connection unavailable • play paused"
  } else {
    const yours = current === (online.active ? online.player : HUMAN)
    turnIndicator.textContent = aiThinking ? "Computer thinking…" : yours ? "Your turn — choose a column" : online.active ? "Your friend's turn" : "Computer's turn"
    turnIndicator.classList.add(current === HUMAN ? "redTurn" : "yellowTurn")
  }
  modalSubEl.textContent = inspecting ? playerName(mini.owner) + " won this board" :
    selectionNotice || (gameMode === "board" && activeBoard === null ? "Your first disc selects this board." : "")

  bigEl.innerHTML = ""
  bigEl.classList.toggle("inspecting", inspecting)
  const help = document.querySelector(".footerHelp > div")
  help.textContent = inspecting ? "Claimed board · view only" :
    current === localPlayer ? "Choose a column to drop a disc" : "Waiting for the next move"

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("button")
      cell.className = "bigCell"
      const landing = lowestEmptyRow(mini.grid, c)
      cell.disabled = inspecting || landing < 0 || aiThinking || pendingMove || (online.active && (!online.connected || current !== localPlayer))
      cell.tabIndex = r === landing ? 0 : -1
      cell.setAttribute("aria-label", "Column " + (c + 1) + (landing < 0 ? ", full" : ""))
      if (!cell.disabled) {
        const preview = on => bigEl.children[landing * COLS + c]?.classList.toggle("preview", on)
        cell.onpointerenter = cell.onfocus = () => preview(true)
        cell.onpointerleave = cell.onblur = () => preview(false)
      }
      if (inspecting && mini.winningCells?.has(r * COLS + c)) {
        cell.classList.add("winningCell")
        cell.setAttribute("aria-label", "Winning disc")
      }

      const disc = document.createElement("div")
      disc.className = "disc"
      if (latestDisc?.tile === overlayTile && latestDisc.row === r && latestDisc.col === c && mini.grid[r][c] !== EMPTY) {
        disc.classList.add("latestDisc")
        cell.setAttribute("title", "Most recent disc played")
      }
      const v = mini.grid[r][c]
      if (v === HUMAN) disc.classList.add("p1")
      if (v === AI) disc.classList.add("p2")

      cell.appendChild(disc)

      cell.addEventListener("click", () => {
        if (inspecting || feedbackTimer !== null || boardSelectionTimer !== null) return
        if (online.active ? current !== online.player : current !== HUMAN) return
        playMove(overlayTile, c)
      })

      bigEl.appendChild(cell)
    }
  }
}

function renderAll() {
  renderMeta()
  renderOverlay()
}

function startMatch() {
  if (online.active) {
    if (isGuest() || !online.connected) return
    matchId++
    online.send({ type: "reset", mode: modeEl.value, time: timeEl.value, id: matchId })
  }
  newGame()
  sendClock()
}
document.getElementById("reset").addEventListener("click", startMatch)
online.onSetup = newGame
online.onStart = () => {
  if (!isGuest()) startMatch()
}
online.onLeave = () => {
  timeEl.value = localTime
  newGame()
}
online.onState = () => {
  if (limit && !gameOver) {
    if (!online.connected && !pausedClock) pausedClock = clock.stop()
    if (online.connected && pausedClock) {
      clock.run(current, pausedClock.delay)
      pausedClock = null
      sendClock()
    }
    showClocks()
  }
  setStatus()
  renderAll()
}
online.onReset = message => {
  if (!["free", "board"].includes(message.mode)) return
  const time = message.time ?? "0"
  if (![...timeEl.options].some(option => option.value === time)) return
  matchId = message.id ?? 0
  timeEl.value = time
  modeEl.value = message.mode
  newGame()
}
online.onClock = message => {
  if (!isGuest() || !limit || message.id !== matchId || message.n !== moveNumber) return
  const { remaining, delay } = message
  if (!Array.isArray(remaining) || remaining.length !== 2 || !remaining.every(n => Number.isFinite(n) && n >= 0 && n <= limit)) return
  if (!Number.isFinite(delay) || delay < 0 || delay > resultDelay) return
  clock.load(remaining)
  if (!gameOver) {
    if (!remaining[current - 1]) return finishOnTime()
    if (online.connected) clock.run(current, delay)
    else pausedClock = { remaining, delay }
  }
  showClocks()
}
online.onMove = message => {
  if (gameOver || !online.connected || (message.id ?? 0) !== matchId || message.n !== moveNumber) return
  if (current === online.player && !(isGuest() && limit && pendingMove)) return
  if (!Number.isInteger(message.t) || !Number.isInteger(message.c) || message.t < 0 || message.t >= minis.length || message.c < 0 || message.c >= COLS || !isMetaPlayable(message.t) || lowestEmptyRow(minis[message.t].grid, message.c) < 0) return
  if (current !== online.player) openOverlay(message.t, true)
  else if (!overlayOpen || overlayTile !== message.t) openOverlay(message.t)
  playMove(message.t, message.c, true)
}
difficultyEl.addEventListener("change", startMatch)
handicapEl.addEventListener("change", () => {
  if (online.active || !limit) return
  try { localStorage.setItem("connect4-handicap", handicapEl.value) } catch {}
  startMatch()
})
modeEl.addEventListener("change", startMatch)
timeEl.addEventListener("change", () => {
  if (!isGuest()) localTime = timeEl.value
  startMatch()
})
document.getElementById("closeOverlay").addEventListener("click", closeOverlay)
document.getElementById("backToMyBoard").addEventListener("click", () => {
  const player = online.active ? online.player : HUMAN
  const tile = lastBoardByPlayer[player]
  if (tile !== null && !gameOver && isMetaPlayable(tile)) openOverlay(tile)
})

overlayEl.addEventListener("click", (e) => {
  if (e.target === overlayEl) boardSelectionTimer !== null ? revealBoard() : closeOverlay()
})

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && overlayOpen) closeOverlay()
})

newGame()
