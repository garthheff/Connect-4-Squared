// Charge elapsed time at move boundaries, even when background tabs throttle timers.
function createMatchClock(now = () => performance.now()) {
  let bank = [0, 0]
  let running = 0
  let start = 0

  function read() {
    const time = now()
    const remaining = bank.slice()
    if (running) {
      remaining[running - 1] = Math.max(0, remaining[running - 1] - Math.max(0, time - start))
    }
    return { remaining, delay: running ? Math.max(0, start - time) : 0 }
  }

  function stop() {
    const snapshot = read()
    bank = snapshot.remaining
    running = 0
    return snapshot
  }

  function run(player, delay = 0) {
    running = player
    start = now() + delay
  }

  function load(remaining) {
    bank = remaining.slice()
    running = 0
  }

  return { read, stop, run, load }
}
