(() => {
  const rules = document.getElementById("rulesDialog")
  document.getElementById("rulesButton").addEventListener("click", () => rules.showModal())
  document.getElementById("closeRules").addEventListener("click", () => rules.close())
  const settings = document.getElementById("settingsDialog")
  document.getElementById("settingsButton").onclick = () => settings.showModal()
  const theme = document.getElementById("theme")
  let saved
  try { saved = localStorage.getItem("connect4-theme") } catch {}
  theme.value = ["light", "dark", "colourful"].includes(saved) ? saved : "dark"
  function applyTheme() {
    document.documentElement.dataset.theme = theme.value
    try { localStorage.setItem("connect4-theme", theme.value) } catch {}
  }
  theme.addEventListener("change", applyTheme)
  applyTheme()
  const colours = [...settings.querySelectorAll('input[type="color"]')]
  function applyColours() {
    colours.forEach((input, index) => {
      document.documentElement.style.setProperty("--p" + (index + 1), input.value)
      try { localStorage.setItem(input.id, input.value) } catch {}
    })
    document.getElementById("colourHint").textContent = colours[0].value === colours[1].value
      ? "Both players have the same colour. Choose different colours to tell them apart."
      : "These colours apply on this device."
  }
  for (const input of colours) {
    let savedColour
    try { savedColour = localStorage.getItem(input.id) } catch {}
    if (/^#[0-9a-f]{6}$/i.test(savedColour)) input.value = savedColour
    input.addEventListener("input", applyColours)
  }
  document.getElementById("restoreColours").onclick = () => {
    for (const input of colours) input.value = input.defaultValue
    applyColours()
  }
  applyColours()

  const board = document.getElementById("bigBoard")
  // Allow room for wrapped controls even on a short landscape display.
  const modal = document.querySelector(".modal")
  const area = modal.querySelector(".playArea")
  const header = modal.querySelector(".modalTop")
  const footer = modal.querySelector(".footerHelp")
  function fitBoard() {
    if (!modal.clientWidth) return
    const css = getComputedStyle(modal)
    const space = parseFloat(css.maxHeight) - 3 - 2 * parseFloat(css.paddingTop)
      - header.offsetHeight - footer.offsetHeight - (footer.offsetHeight ? 2 : 1) * parseFloat(css.rowGap)
    area.style.setProperty("--fit", Math.max(80, space * 7 / 6) + "px")
  }
  const sizing = new ResizeObserver(fitBoard)
  sizing.observe(header)
  sizing.observe(footer)
  addEventListener("resize", fitBoard)

  const meta = document.getElementById("meta")
  function drawWinningStrike(container, selector, winnerClass) {
    container.querySelector(".winningStrike")?.remove()
    const cells = Array.from(container.querySelectorAll(selector))
    if (!cells.some(cell => cell.classList.contains(winnerClass))) return
    if (!container.clientWidth || !container.clientHeight) return
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    svg.classList.add("winningStrike")
    svg.setAttribute("viewBox", `0 0 ${container.clientWidth} ${container.clientHeight}`)
    svg.setAttribute("aria-hidden", "true")
    const won = (r, c) => r >= 0 && r < 6 && c >= 0 && c < 7 && cells[r * 7 + c]?.classList.contains(winnerClass)
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        if (!won(r, c) || won(r - dr, c - dc)) continue
        let length = 1
        while (won(r + dr * length, c + dc * length)) length++
        if (length < 4) continue
        const first = cells[r * 7 + c]
        const last = cells[(r + dr * (length - 1)) * 7 + c + dc * (length - 1)]
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line")
        line.setAttribute("x1", first.offsetLeft + first.offsetWidth / 2)
        line.setAttribute("y1", first.offsetTop + first.offsetHeight / 2)
        line.setAttribute("x2", last.offsetLeft + last.offsetWidth / 2)
        line.setAttribute("y2", last.offsetTop + last.offsetHeight / 2)
        svg.appendChild(line)
      }
    }
    container.appendChild(svg)
  }
  function refreshStrikes() {
    drawWinningStrike(meta, ".tile", "winningTile")
    drawWinningStrike(board, ".bigCell", "winningCell")
  }
  const strikeObserver = new MutationObserver(records => {
    if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1 && !node.classList.contains("winningStrike")))) refreshStrikes()
  })
  strikeObserver.observe(meta, { childList: true })
  strikeObserver.observe(board, { childList: true })
  const strikeResize = new ResizeObserver(refreshStrikes)
  strikeResize.observe(meta)
  strikeResize.observe(board)
  refreshStrikes()
})()
