/** The sign of the app at work: rings leave the dot until there is something to show. */
export function Loading({ text }: { text: string }) {
  return (
    <div className="loading" role="status">
      <div className="radar" aria-hidden="true">
        {[0, 700, 1400].map((wait) => (
          <span key={wait} className="ripple" style={{ animationDelay: `${wait}ms` }} />
        ))}
        <span className="dot" />
      </div>
      <p>{text}</p>
    </div>
  );
}
