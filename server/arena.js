import { createServer } from "node:http";
import { randomInt, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "socket.io";
import { PASSAGES } from "./passages.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const COLORS = ["#7b1a1a", "#ff7a59", "#2fbf71", "#c77dff", "#ffb703", "#00b4d8", "#ef476f", "#8d99ae"];
const MAX_PLAYERS = COLORS.length;

export function createArena({
  countdownMs = 3000,
  graceMs = 15000,
  raceLimitMs = 180000,
  maxCharsPerSec = 25,
} = {}) {
  const app = express();
  app.use(express.static(fileURLToPath(new URL("../client/dist", import.meta.url))));
  const http = createServer(app);
  const io = new Server(http, { maxHttpBufferSize: 1e4 });
  const rooms = new Map();
  let closed = false;

  const newCode = () => {
    let code;
    do code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    while (rooms.has(code));
    return code;
  };

  const snapshot = (room) => ({
    code: room.code,
    status: room.status,
    mode: room.mode,
    passage: room.status === "lobby" ? "" : room.passage,
    startsIn: room.status === "countdown" ? Math.max(0, room.startAt - Date.now()) : 0,
    players: [...room.players.values()].map(({ token, socketId, timer, typed, keys, correct, gone, ...p }) => p),
  });
  const broadcast = (room) => io.to(room.code).emit("room", snapshot(room));

  const resetPlayer = (p) =>
    Object.assign(p, { ready: false, spectator: false, typed: "", position: 0, progress: 0, wpm: 0, accuracy: 100, finishMs: null, dnf: false, keys: 0, correct: 0 });

  // Only characters the player really had to type count towards WPM (not auto-indentation).
  const typedChars = (text) => text.replace(/\n[ \t]+/g, "\n").length;

  function endRace(room) {
    clearTimeout(room.limitTimer);
    room.status = "finished";
    for (const p of room.players.values()) if (!p.spectator && p.finishMs === null) p.dnf = true;
    broadcast(room);
  }

  // A race ends once nobody who can still finish remains. Disconnected players
  // still count until their grace period runs out.
  function maybeEnd(room) {
    if (room.status !== "racing") return;
    const pending = [...room.players.values()].some((p) => !p.spectator && !p.dnf && p.finishMs === null);
    if (!pending) endRace(room);
  }

  function maybeStart(room) {
    if (room.status !== "lobby") return;
    const players = [...room.players.values()];
    if (!players.length || !players.every((p) => p.ready && p.connected)) return;
    const list = PASSAGES[room.mode];
    room.passage = list[randomInt(list.length)];
    room.status = "countdown";
    room.startAt = Date.now() + countdownMs;
    room.startTimer = setTimeout(() => {
      room.status = "racing";
      room.limitTimer = setTimeout(() => endRace(room), raceLimitMs);
      broadcast(room);
      maybeEnd(room);
    }, countdownMs);
  }

  function removePlayer(room, player) {
    clearTimeout(player.timer);
    room.players.delete(player.id);
    // Delete the room once nobody who might come back is left.
    if ([...room.players.values()].every((p) => p.gone)) {
      clearTimeout(room.startTimer);
      clearTimeout(room.limitTimer);
      rooms.delete(room.code);
      return;
    }
    maybeStart(room);
    maybeEnd(room);
    broadcast(room);
  }

  io.on("connection", (socket) => {
    let room = null;
    let player = null;

    const leave = () => {
      if (!room || player.socketId !== socket.id) return;
      socket.leave(room.code);
      removePlayer(room, player);
      room = player = null;
    };

    socket.on("join", (data, reply) => {
      if (typeof reply !== "function") return;
      const { code, name, token, resume } = data || {};
      const target = code ? rooms.get(String(code).toUpperCase()) : null;
      if (code && !target) return reply({ error: "That room doesn't exist." });
      leave();

      let existing = target && [...target.players.values()].find((p) => p.token === token);
      // A duplicated tab shares the token; only a real reconnect may take over a live seat.
      if (existing?.connected && !resume) existing = null;
      if (!existing && target && target.players.size >= MAX_PLAYERS) return reply({ error: "That room is full." });

      room = target;
      if (!room) {
        room = { code: newCode(), status: "lobby", mode: "english", passage: "", players: new Map() };
        rooms.set(room.code, room);
      }
      player = existing;
      if (!player) {
        const used = new Set([...room.players.values()].map((p) => p.color));
        player = resetPlayer({
          id: randomUUID(),
          token: randomUUID(),
          name: String(name || "").trim().slice(0, 20) || "Player",
          color: COLORS.find((c) => !used.has(c)),
        });
        player.spectator = room.status !== "lobby";
        room.players.set(player.id, player);
      }
      clearTimeout(player.timer);
      player.socketId = socket.id;
      player.connected = true;
      player.gone = false;
      socket.join(room.code);
      reply({ code: room.code, id: player.id, token: player.token, typed: player.typed, keys: player.keys, correct: player.correct });
      broadcast(room);
    });

    const active = () => room && player.socketId === socket.id;

    socket.on("ready", (ready) => {
      if (!active() || room.status !== "lobby") return;
      player.ready = !!ready;
      maybeStart(room);
      broadcast(room);
    });

    socket.on("mode", (mode) => {
      if (!active() || room.status !== "lobby" || !Object.hasOwn(PASSAGES, mode)) return;
      room.mode = mode;
      for (const p of room.players.values()) p.ready = false;
      broadcast(room);
    });

    socket.on("progress", (data) => {
      if (!active() || room.status !== "racing" || player.spectator || player.dnf || player.finishMs !== null) return;
      const { typed, keys, correct } = data || {};
      if (typeof typed !== "string" || typed.length > room.passage.length) return;
      const elapsed = Math.max(1, Date.now() - room.startAt);
      let i = 0;
      while (i < typed.length && typed[i] === room.passage[i]) i++;
      // Reject pasted or scripted bursts that no human could type.
      if (typedChars(typed.slice(0, i)) > (elapsed / 1000 + 1) * maxCharsPerSec) return;
      player.typed = typed;
      player.position = typed.length;
      player.progress = Math.floor((typed.length / room.passage.length) * 100);
      if (Number.isInteger(keys) && Number.isInteger(correct) && keys >= 0 && correct >= 0 && correct <= keys)
        Object.assign(player, { keys, correct, accuracy: keys ? Math.round((correct / keys) * 100) : 100 });
      // Under one second the figure is noise, so measure over at least a second.
      player.wpm = Math.round(player.keys / 5 / (Math.max(elapsed, 1000) / 60000));
      if (typed.length === room.passage.length) player.finishMs = elapsed;
      broadcast(room);
      maybeEnd(room);
    });

    socket.on("again", () => {
      if (!active() || room.status !== "finished") return;
      room.status = "lobby";
      for (const p of [...room.players.values()]) {
        if (p.gone) room.players.delete(p.id);
        else resetPlayer(p);
      }
      broadcast(room);
    });

    socket.on("leave", leave);

    socket.on("disconnect", () => {
      if (closed || !active()) return;
      const r = room, p = player;
      p.connected = false;
      if (r.status === "lobby") p.ready = false;
      p.timer = setTimeout(() => {
        // Lobby players and spectators are dropped. Racers stay on the leaderboard.
        if (r.status === "lobby" || p.spectator) return removePlayer(r, p);
        p.gone = true;
        if (p.finishMs === null) p.dnf = true;
        if ([...r.players.values()].every((q) => q.gone)) return removePlayer(r, p);
        maybeEnd(r);
        broadcast(r);
      }, graceMs);
      broadcast(r);
    });
  });

  const close = () => {
    closed = true;
    for (const r of rooms.values()) {
      clearTimeout(r.startTimer);
      clearTimeout(r.limitTimer);
      for (const p of r.players.values()) clearTimeout(p.timer);
    }
    rooms.clear();
    io.close();
  };
  return { http, io, rooms, close };
}
