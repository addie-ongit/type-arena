import { useState } from "react";

export default function Home({ join, error }) {
  const invited = new URLSearchParams(location.search).get("room") || "";
  const [name, setName] = useState("");
  const [code, setCode] = useState(invited);
  const ready = name.trim() !== "";

  // Pressing Enter submits the form, which joins only when a full code is entered.
  function onSubmit(e) {
    e.preventDefault();
    if (ready && code.length === 6) join(name, code);
  }

  return (
    <form className="card" onSubmit={onSubmit}>
      <label>Your name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoFocus />
      </label>

      <button type="button" className={invited ? "quiet" : ""} disabled={!ready} onClick={() => join(name, "")}>
        Create room
      </button>

      <p className="or">or join a friend</p>

      <label>Room code
        <input value={code} onChange={(e) => setCode(e.target.value.trim().toUpperCase())} maxLength={6} />
      </label>
      <button className={invited ? "" : "quiet"} disabled={!ready || code.length !== 6}>Join room</button>

      {!ready && <small>Enter your name to continue.</small>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
