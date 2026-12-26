import test from "node:test";
import assert from "node:assert/strict";
import { io } from "socket.io-client";
import { createArena } from "./arena.js";
import { isPassageCharCorrect, isTypedCharCorrect, skipToNextWord, wrongCharsInCurrentWord } from "../client/src/typing.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function setup(opts) {
  const arena = createArena({ countdownMs: 100, graceMs: 300, maxCharsPerSec: 10000, ...opts });
  await new Promise((r) => arena.http.listen(0, r));
  const url = `http://localhost:${arena.http.address().port}`;
  const clients = [];
  const connect = async (join) => {
    const s = io(url, { transports: ["websocket"], forceNew: true });
    clients.push(s);
    s.on("room", (r) => (s.room = r));
    s.info = await s.emitWithAck("join", join);
    await sleep(30);
    return s;
  };
  return { connect, done: () => { clients.forEach((c) => c.close()); arena.close(); } };
}

test("mistakes are isolated to the word being typed", () => {
  const passage = "one quick brown fox";
  const typed = "one quxck brown fox";

  assert.equal(isPassageCharCorrect(typed, passage, 4), true);
  assert.equal(isPassageCharCorrect(typed, passage, 5), true);
  assert.equal(isPassageCharCorrect(typed, passage, 6), false);
  assert.equal(isPassageCharCorrect(typed, passage, 11), true);
  assert.equal(isPassageCharCorrect(typed, passage, 17), true);

  assert.equal(isTypedCharCorrect(typed, passage, 6), false);
  assert.equal(isTypedCharCorrect(typed, passage, 12), true);
});

test("mistakes in an earlier word do not block later words", () => {
  const passage = "one quick brown fox";

  assert.equal(wrongCharsInCurrentWord("one quxck brown fox", passage), 0);
  assert.equal(wrongCharsInCurrentWord("one quxck brxwn", passage), 1);
  assert.equal(wrongCharsInCurrentWord("one quxck brown", passage), 0);
});

test("space skips the rest of the current word and lands at the next word", () => {
  const passage = "one quick brown fox";

  assert.equal(skipToNextWord("one qu", passage), "one qu\u200B\u200B\u200B ");
  assert.equal(skipToNextWord("one quick", passage), "one quick ");
  assert.equal(skipToNextWord("one quick ", passage), "one quick \u200B\u200B\u200B\u200B\u200B ");
  assert.equal(skipToNextWord("one quick brown fox", passage), null);
});

test("a player can finish after skipping or mistyping words", async () => {
  const { connect, done } = await setup();
  const a = await connect({ name: "A" });
  a.emit("ready", true);
  await sleep(160);
  const text = a.room.passage;
  const wrong = `~${text.slice(1)}`;

  a.emit("progress", { typed: wrong, keys: 1, correct: 0 });
  await sleep(30);
  assert.equal(a.room.players[0].progress, 100);
  assert.equal(a.room.players[0].position, text.length);
  assert.notEqual(a.room.players[0].finishMs, null);
  assert.equal(a.room.status, "finished");
  done();
});

test("full race: lobby, countdown, finish, leaderboard, rematch", async () => {
  const { connect, done } = await setup();
  const a = await connect({ name: "A" });
  assert.match(a.info.code, /^[A-Z2-9]{6}$/);
  const b = await connect({ name: "B", code: a.info.code.toLowerCase() });
  a.emit("ready", true);
  await sleep(30);
  assert.equal(a.room.status, "lobby");
  b.emit("ready", true);
  await sleep(30);
  assert.equal(a.room.status, "countdown");
  a.emit("progress", { typed: a.room.passage, keys: 1, correct: 1 });
  await sleep(150);
  assert.equal(a.room.status, "racing");
  assert.equal(a.room.players[0].progress, 0, "typing during countdown is ignored");
  const text = a.room.passage;
  a.emit("progress", { typed: text, keys: text.length + 5, correct: text.length });
  await sleep(30);
  assert.equal(a.room.status, "racing");
  b.emit("progress", { typed: text, keys: text.length, correct: text.length });
  await sleep(30);
  assert.equal(b.room.status, "finished");
  assert.ok(b.room.players[0].finishMs < b.room.players[1].finishMs);
  assert.ok(!("token" in b.room.players[0]), "tokens stay private");
  a.emit("again");
  await sleep(30);
  assert.equal(b.room.status, "lobby");
  done();
});

test("disconnect: resume within grace, DNF after it", async () => {
  const { connect, done } = await setup();
  const a = await connect({ name: "A" });
  const code = a.info.code;
  let b = await connect({ name: "B", code });
  a.emit("ready", true);
  b.emit("ready", true);
  await sleep(160);
  const text = a.room.passage;
  b.emit("progress", { typed: text.slice(0, 5), keys: 5, correct: 5 });
  await sleep(30);
  b.close();
  await sleep(50);
  b = await connect({ name: "B", code, token: b.info.token });
  assert.equal(b.info.typed, text.slice(0, 5));
  assert.equal(a.room.players.length, 2);
  b.close();
  a.emit("progress", { typed: text, keys: text.length, correct: text.length });
  await sleep(450);
  assert.equal(a.room.status, "finished");
  assert.equal(a.room.players[1].dnf, true);
  done();
});

test("late joiners spectate, bad rooms fail, bursts are rejected", async () => {
  const { connect, done } = await setup({ maxCharsPerSec: 25 });
  const bad = await connect({ name: "X", code: "NOPE00" });
  assert.ok(bad.info.error);
  const a = await connect({ name: "A" });
  a.emit("ready", true);
  await sleep(160);
  const late = await connect({ name: "L", code: a.info.code });
  assert.equal(late.room.players[1].spectator, true);
  a.emit("progress", { typed: a.room.passage, keys: 1, correct: 1 });
  await sleep(30);
  assert.equal(a.room.players[0].progress, 0);
  done();
});

test("a finisher who drops keeps their time and doesn't block the rematch", async () => {
  const { connect, done } = await setup();
  const a = await connect({ name: "A" });
  const b = await connect({ name: "B", code: a.info.code });
  a.emit("ready", true);
  b.emit("ready", true);
  await sleep(160);
  const text = a.room.passage;
  b.emit("progress", { typed: text, keys: text.length, correct: text.length });
  await sleep(30);
  b.close();
  await sleep(450);
  assert.equal(a.room.players[1].dnf, false);
  a.emit("progress", { typed: text, keys: text.length, correct: text.length });
  await sleep(30);
  a.emit("again");
  await sleep(30);
  assert.equal(a.room.players.length, 1);
  a.emit("ready", true);
  await sleep(30);
  assert.equal(a.room.status, "countdown");
  done();
});
