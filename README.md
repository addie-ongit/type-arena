# Typing Arena

A real-time multiplayer typing race. React + Vite on the client, Node + Express + Socket.IO on the server.

## Run it
Needs Node 22.12 or newer.

    npm install
    npm run dev                     # development: open http://localhost:5173
    npm run build && npm start      # production: open http://localhost:3001
    npm test                        # server tests

To try multiplayer on your own, open the invite link in a second tab.

## Read the code in this order
1. `server/arena.js` – the rules: rooms, lobby > countdown > racing > finished, stats, disconnects
2. `client/src/useRoom.js` – the only file that talks to the socket
3. `client/src/Race.jsx` – typing, colouring, progress bars, ghost cursors
4. `client/src/useThrottle.js` – limits updates to one per 150 ms, always sending the latest

## Decisions you should be able to explain
- **Server is in charge.** It picks the passage, runs the countdown, computes progress and WPM, and records finish times. Clients only report what was typed.
- **Accuracy** counts every keystroke, so fixing a mistake doesn't restore 100%. These counts come from the client, so a modified client could fake accuracy.
- **Anti-cheat is basic.** Paste is blocked and impossibly fast updates are rejected. A careful bot could still pass.
- **Disconnects.** A player has 15 s to return and resume. After that they're marked as not finished. Anyone who already finished keeps their time.
- **Late joiners** spectate and join the next race.
- **Rooms live in memory,** so restarting the server clears them and only one server instance can run.

## Deploying
Use a host that runs a long-lived Node process with WebSockets. Build command: `npm install && npm run build`. Start command: `npm start`.
