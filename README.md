https://garthheff.github.io/Connect-4-Squared/

# Connect-4-Squared 
Connect-4², I heard you liked Connect 4, so I put Connect 4 in your Connect 4.

A proof-of-concept game inspired while playing a game of Connect 4, tossed at ChatGPT and refined into this prototype.

## Game modes

- **Free Choice:** choose any playable mini-board on each turn.
- **Classic (default):** Player 1 chooses the first board by dropping a disc. Players stay there until it is won, then Player 2 chooses the next board and plays its opening disc. Selection alternates regardless of who wins. Draws reset the same board. Online, the host controls the mode. Changing mode starts a new game for both players.

## Computer opponents

- **Easy** chooses a random legal mini board and column.
- **Medium** looks for immediate wins and blocks, prefers useful central moves, and occasionally chooses another strong move.
- **Hard** searches every legal move and every immediate human reply, evaluating both the mini boards and the meta board.

Changing the difficulty starts a fresh game.

## Chess clock

Choose **Untimed** (the default) or **1, 3, 5, 10 or 15 minutes**. The limit covers the whole match in either mode. Only the player to move uses time, including time spent choosing a board or reading the rules. The clock turns red in the last ten seconds. Reaching zero loses the game.

In timed computer matches, **Computer handicap** divides the computer’s starting time by 2, 3, 4 or 6. The default **4×** gives the computer 1:15 in a five-minute game. Choose **Equal time** to disable it. The browser remembers your choice. Changing the time or handicap starts a new match immediately. Online friends always get equal time.

Timed games skip the board selection animation and allow a short pause for mini-board results. Online, both players need the same version. The host sets the limit, confirms moves when they arrive and sends both clocks after each move. The clocks pause during a detected disconnection.

The game has no build step: open `index.html` directly or serve the folder with any static web server.

## Online friends

Open the same version on both devices. Choose **Online friend**, create an invite, and send it privately. Hosted games generate a link. When hosting from a local file or localhost, send the invite code for the guest to paste in their own copy. The guest selects **Join invite / accept reply**, then sends their reply code back. The host pastes that code and accepts it. Keep both pages open. Player 1 (host) starts and controls new games.

Moves travel directly over WebRTC, with no signalling server or TURN relay. A public Google STUN service discovers network addresses; restrictive networks may prevent connection. Codes contain network connection details: share privately. Reconnect with a new invite; games are not saved. Invite links need a reachable web URL, not a local file or localhost URL.
