// Manual WebRTC signalling. No game server, accounts, or relay.
window.onlineGame = (() => {
  let peer = null
  let channel = null
  let player = 1
  let active = false
  let generation = 0
  const dialog = document.getElementById("connectionDialog")
  const input = document.getElementById("connectionInput")
  const output = document.getElementById("connectionOutput")
  const status = document.getElementById("connectionStatus")
  const share = document.getElementById("shareCode")
  const leaveButton = document.getElementById("leaveOnline")
  const report = text => { status.textContent = text }
  const encode = description => btoa(JSON.stringify(description))
  function decode(value) {
    const code = value.includes("#invite=") ? value.split("#invite=")[1] : value
    if (code.length > 100000) throw new Error("Code is too long")
    const description = JSON.parse(atob(decodeURIComponent(code.trim())))
    if (!["offer", "answer"].includes(description.type) || typeof description.sdp !== "string") throw new Error("Invalid connection code")
    return description
  }
  function leave() {
    if (!active) return
    generation++
    active = false
    if (channel) channel.close()
    if (peer) peer.close()
    channel = peer = null
    output.value = ""
    share.hidden = leaveButton.hidden = true
    api.onLeave?.()
  }
  function setup(role) {
    if (active) leave()
    player = role
    active = true
    leaveButton.hidden = false
    api.onSetup?.()
    peer = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] })
    const thisPeer = peer
    peer.onconnectionstatechange = () => {
      if (peer !== thisPeer) return
      if (peer.connectionState === "connected") {
        if (api.connected) report("Connected. Keep this tab open while you play.")
        api.onState?.()
      } else if (["failed", "disconnected", "closed"].includes(peer.connectionState)) {
        report("Connection lost or unavailable. Create a fresh invite to reconnect. Some networks cannot connect without a relay.")
        api.onState?.()
      }
    }
    return peer
  }
  function bind(nextChannel) {
    channel = nextChannel
    channel.onopen = () => {
      if (channel !== nextChannel) return
      share.hidden = true
      input.value = output.value = ""
      report("Connected! The host is Player 1 and the guest is Player 2.")
      api.onStart?.()
      dialog.close()
    }
    channel.onclose = () => {
      if (channel !== nextChannel) return
      report("Disconnected. Start a fresh invite to reconnect.")
      api.onState?.()
    }
    channel.onmessage = event => {
      if (channel !== nextChannel) return
      try {
        if (event.data.length > 1000) return
        const message = JSON.parse(event.data)
        if (message.type === "move") api.onMove?.(message)
        if (message.type === "reset" && player === 2) api.onReset?.(message)
        if (message.type === "clock" && player === 2) api.onClock?.(message)
      } catch { report("Received an invalid message.") }
    }
  }
  async function gather(connection) {
    // A blocked STUN request can hang even after local candidates are ready.
    if (connection.iceGatheringState !== "complete") await new Promise(resolve => {
      const timeout = setTimeout(finish, 8000)
      function finish() {
        clearTimeout(timeout)
        connection.removeEventListener("icegatheringstatechange", listener)
        resolve()
      }
      function listener() { if (connection.iceGatheringState === "complete") finish() }
      connection.addEventListener("icegatheringstatechange", listener)
    })
    if (connection === peer && !connection.localDescription.sdp.includes("a=candidate:")) {
      throw new Error("No network address available. Try another network or browser.")
    }
    return connection.iceGatheringState === "complete" ? "" : " Discovery timed out, so this may only work on the same network."
  }
  async function run(action) {
    try {
      if (!window.RTCPeerConnection) throw new Error("This browser does not support WebRTC.")
      report("Preparing connection…")
      await action()
    } catch (error) { report(error.message || "Unable to connect. Try a fresh invite.") }
  }
  const api = {
    get active() { return active },
    get player() { return player },
    get connected() { return channel?.readyState === "open" && !["failed", "disconnected", "closed"].includes(peer?.connectionState) },
    send(message) { if (!api.connected) return false; channel.send(JSON.stringify(message)); return true },
    leave
  }
  document.getElementById("online").onclick = () => dialog.showModal()
  document.getElementById("closeConnection").onclick = () => dialog.close()
  leaveButton.onclick = () => { leave(); input.value = ""; report("Returned to computer play."); dialog.close() }
  document.getElementById("hostOnline").onclick = () => run(async () => {
    const connection = setup(1)
    const token = generation
    bind(connection.createDataChannel("connect4"))
    await connection.setLocalDescription(await connection.createOffer())
    const note = await gather(connection)
    if (token !== generation) return
    const local = location.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
    const code = encode(connection.localDescription)
    output.value = local ? code : location.href.split("#")[0] + "#invite=" + code
    share.hidden = false
    report((local ? "Send this code to your friend. They can paste it into Online friend on their own copy of the game." : "Send this invite link. Then paste your friend's reply code above.") + note)
    api.onState?.()
  })
  document.getElementById("acceptOnline").onclick = () => run(async () => {
    const description = decode(input.value)
    if (description.type === "answer") {
      if (!peer || player !== 1 || peer.signalingState !== "have-local-offer") throw new Error("Create an invite first, then accept its reply.")
      await peer.setRemoteDescription(description)
      report("Reply accepted. Connecting…")
    } else {
      const connection = setup(2)
      const token = generation
      connection.ondatachannel = event => { if (peer === connection) bind(event.channel) }
      await connection.setRemoteDescription(description)
      await connection.setLocalDescription(await connection.createAnswer())
      const note = await gather(connection)
      if (token !== generation) return
      output.value = encode(connection.localDescription)
      share.hidden = false
      report("Send this reply code to the host. Keep this page open." + note)
      api.onState?.()
    }
  })
  document.getElementById("copyConnection").onclick = async () => {
    try { await navigator.clipboard.writeText(output.value); report("Copied. Send it privately to your friend.") }
    catch { output.select(); report("Select the text and copy it manually.") }
  }
  if (location.hash.startsWith("#invite=")) {
    input.value = location.href
    history.replaceState(null, "", location.href.split("#")[0])
    dialog.showModal()
  }
  return api
})()
