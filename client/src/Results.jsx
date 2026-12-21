export default function Results({ room, me, onAgain }) {
  const ranked = room.players
    .filter((p) => !p.spectator)
    .sort((a, b) => (a.finishMs ?? Infinity) - (b.finishMs ?? Infinity) || b.progress - a.progress);

  return (
    <section className="card wide">
      <h2>Leaderboard</h2>
      <table>
        <thead><tr><th>#</th><th>Player</th><th>Time</th><th>WPM</th><th>Accuracy</th></tr></thead>
        <tbody>
          {ranked.map((p, i) => (
            <tr key={p.id}>
              <td>{p.finishMs !== null ? i + 1 : "–"}</td>
              <td><span style={{ color: p.color }}>●</span> {p.name}{p.id === me.id && " (you)"}</td>
              <td>{p.finishMs !== null ? `${(p.finishMs / 1000).toFixed(2)}s` : `Did not finish (${p.progress}%)`}</td>
              <td>{p.wpm}</td>
              <td>{p.accuracy}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={onAgain}>Race again</button>
    </section>
  );
}
