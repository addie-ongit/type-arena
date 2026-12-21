import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

// sessionStorage is per tab, so a refresh keeps your seat but a new tab is a new player.
const store = {
  get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} },
};

const setUrl = (code) => history.replaceState(null, "", code ? `?room=${code}` : location.pathname);

// All the socket logic lives here; the components only deal with plain data.
export function useRoom() {
  const socket = useRef(null);
  const session = useRef(null);
  const [room, setRoom] = useState(null);
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(true);

  async function join(name, code, resume = false) {
    const token = code ? store.get(`token:${code.toUpperCase()}`) : null;
    const reply = await socket.current.emitWithAck("join", { name, code, token, resume });
    if (reply.error) {
      session.current = null;
      setRoom(null);
      setUrl(null);
      return setError(reply.error);
    }
    setError("");
    store.set(`token:${reply.code}`, reply.token);
    store.set("seat", JSON.stringify({ name, code: reply.code }));
    session.current = { name, code: reply.code };
    setMe(reply);
    setUrl(reply.code);
  }

  useEffect(() => {
    const s = (socket.current = io());
    s.on("room", (r) => setRoom({ ...r, startAt: Date.now() + r.startsIn }));
    s.on("connect", () => {
      setOnline(true);
      if (session.current) return join(session.current.name, session.current.code, true);
      // After a page refresh, go straight back to the room in the URL.
      let seat = null;
      try { seat = JSON.parse(store.get("seat")); } catch {}
      if (seat && seat.code === new URLSearchParams(location.search).get("room")) join(seat.name, seat.code, true);
    });
    s.on("disconnect", () => setOnline(false));
    return () => s.close();
  }, []);

  function leave() {
    socket.current.emit("leave");
    session.current = null;
    store.set("seat", "");
    setRoom(null);
    setUrl(null);
  }

  const send = (event, data) => socket.current.emit(event, data);
  return { room, me, error, online, join, leave, send };
}
