import { useState } from "react";

export default function Lobby({ room, self, send }) {
  const [copied, setCopied] = useState("");
  const copy = () =>
    Promise.resolve(navigator.clipboard?.writeText(location.href) ?? Promise.reject())
      .then(() => setCopied("Link copied"), () => setCopied(location.href));

  return (
    <section className="card">
      <p>Room code <strong className="code">{room.code}</strong></p>
      <button className="quiet" onClick={copy}>Copy invite link</button>
      {copied && <small>{copied}</small>}
      <fieldset>
        <legend>Mode (changing it resets ready)</legend>
        {["english", "code"].map((m) => (
          <label key={m} className="inline">
            <input type="radio" checked={room.mode === m} onChange={() => send("mode", m)} />
            {m === "code" ? "Code" : "English"}
          </label>
        ))}
      </fieldset>
      <ul>
        {room.players.map((p) => (
          <li key={p.id}>
            <span style={{ color: p.color }}>●</span> {p.name}{p.id === self.id && " (you)"}
            <em>{!p.connected ? "Reconnecting…" : p.ready ? "Ready" : "Not ready"}</em>
          </li>
        ))}
      </ul>
      <button onClick={() => send("ready", !self.ready)}>{self.ready ? "Not ready" : "I'm ready"}</button>
    </section>
  );
}
