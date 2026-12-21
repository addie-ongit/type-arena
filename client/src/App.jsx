import { useState } from "react";
import { useRoom } from "./useRoom.js";
import Home from "./Home.jsx";
import Lobby from "./Lobby.jsx";
import Race from "./Race.jsx";
import Results from "./Results.jsx";

export default function App() {
  const api = useRoom();
  const { room, me, online, leave } = api;
  const [race, setRace] = useState(0);
  const self = room?.players.find((p) => p.id === me?.id);

  return (
    <main>
      <header>
        <h1>Typing Arena</h1>
        {room && <button className="quiet" onClick={leave}>Leave room {room.code}</button>}
      </header>
      {!online && <p className="banner" role="status">Connection lost. Reconnecting…</p>}
      {!room || !self ? (
        <Home {...api} />
      ) : room.status === "lobby" ? (
        <Lobby {...api} self={self} />
      ) : room.status === "finished" ? (
        <Results {...api} onAgain={() => { setRace(race + 1); api.send("again"); }} />
      ) : (
        <Race key={`${room.code}-${race}-${room.passage}`} {...api} self={self} />
      )}
    </main>
  );
}
