import { useEffect, useRef, useState } from "react";
import { useThrottle } from "./useThrottle.js";
import { isPassageCharCorrect, isTypedCharCorrect, skipToNextWord, wrongCharsInCurrentWord } from "./typing.js";

const MAX_WRONG = 8;

const firstMistake = (typed, passage) => {
  let i = 0;
  while (i < typed.length && typed[i] === passage[i]) i++;
  return i;
};

export default function Race({ room, me, self, send }) {
  const { passage, status, startAt } = room;
  const [typed, setTyped] = useState(me.typed || "");
  const stats = useRef({ keys: me.keys || 0, correct: me.correct || 0 });
  const input = useRef(null);
  const [now, setNow] = useState(Date.now());
  const sendProgress = useThrottle((data) => send("progress", data), 150);
  const racing = status === "racing";
  const canType = racing && !self.spectator && !self.dnf && self.finishMs === null;

  useEffect(() => {
    if (racing) return input.current?.focus();
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [racing]);

  // Resend after a reconnect, in case the last update was lost.
  useEffect(() => {
    if (canType && typed) sendProgress({ typed, ...stats.current }, true);
  }, [me]);

  function onChange(e) {
    if (!canType) return;
    let next = e.target.value;
    let same = 0;
    while (same < typed.length && typed[same] === next[same]) same++;
    const added = next.length - same;
    if (added > 2) return; // blocks paste and autocomplete
    for (let i = same; i < next.length; i++) {
      stats.current.keys++;
      if (isTypedCharCorrect(next, passage, i)) stats.current.correct++;
    }
    // Code mode: indentation is filled in after a correct Enter.
    if (added > 0 && next.endsWith("\n") && firstMistake(next, passage) === next.length)
      next += passage.slice(next.length).match(/^[ \t]*/)[0];
    if (next.length > passage.length || wrongCharsInCurrentWord(next, passage) > MAX_WRONG) return;
    setTyped(next);
    sendProgress({ typed: next, ...stats.current }, next.length === passage.length);
  }

  function onKeyDown(e) {
    if (!canType || e.key !== " ") return;
    const next = skipToNextWord(typed, passage);
    if (next === null) return;

    e.preventDefault();
    const skippedLetters = [...passage.slice(typed.length, next.length)].filter((ch) => !/\s/.test(ch)).length;
    stats.current.keys += Math.max(1, skippedLetters);
    if (/\s/.test(passage[typed.length] || "")) stats.current.correct++;
    setTyped(next);
    sendProgress({ typed: next, ...stats.current }, next.length === passage.length);
  }

  const others = room.players.filter((p) => p.id !== self.id && !p.spectator);

  return (
    <section>
      {!racing && <p className="countdown" role="status">{Math.max(1, Math.ceil((startAt - now) / 1000))}</p>}
      {self.spectator && <p className="banner">You're spectating. You'll join the next race.</p>}
      {self.finishMs !== null && <p className="banner">Finished in {(self.finishMs / 1000).toFixed(1)}s. Waiting for the others…</p>}

      <ul className="tracks">
        {room.players.filter((p) => !p.spectator).map((p) => (
          <li key={p.id}>
            <span>{p.name}{p.id === self.id && " (you)"}</span>
            <div className="bar"><div style={{ width: `${p.progress}%`, background: p.color }} /></div>
            <span className="stats">
              {p.dnf ? "Left" : !p.connected ? "Reconnecting…" : `${p.progress}% · ${p.wpm} WPM · ${p.accuracy}%`}
            </span>
          </li>
        ))}
      </ul>

      <pre className={`passage ${room.mode}`} onClick={() => input.current?.focus()}>
        {[...passage].map((ch, i) => {
          const ghosts = others.filter((p) => p.position === i);
          const cls = [
            i < typed.length
              ? isPassageCharCorrect(typed, passage, i)
                ? "ok"
                : "bad"
              : "",
            canType && i === typed.length ? "caret" : "",
          ].join(" ");
          return (
            <span key={i} className={cls} style={ghosts.length ? { boxShadow: `inset 0 -3px 0 ${ghosts[0].color}` } : null}
              title={ghosts.map((g) => g.name).join(", ") || undefined}>
              {ch === "\n" ? "↵\n" : ch}
            </span>
          );
        })}
      </pre>

      {!self.spectator && (
        <textarea ref={input} className="input" value={typed} onChange={onChange} disabled={!canType}
          aria-label="Type the passage here" placeholder={racing ? "Type here" : "Get ready…"} rows={2}
          onKeyDown={onKeyDown}
          onPaste={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}
          onSelect={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
      )}
    </section>
  );
}
