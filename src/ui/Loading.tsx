import { WHEEL, angleOf, spansFor, startsFor } from './branchWheel';

const COUNTS = [7, 6, 5, 6];
const spans = spansFor(COUNTS, -1);
const starts = startsFor(spans);
const angles = COUNTS.flatMap((count, i) => Array.from({ length: count }, (_, n) => angleOf(starts[i]!, spans[i]!, count, n)));

/** The wheel before anything is on it: a light runs over its empty places until there is something to show. */
export function Loading({ text }: { text: string }) {
  return (
    <div className="loading" role="status">
      <svg className="blank-wheel" viewBox="-200 -200 400 400" aria-hidden="true">
        <circle className="hub" r={WHEEL.hub} />
        {spans.map((span, i) => (
          <circle
            key={i}
            className="arc"
            r={WHEEL.sentence}
            pathLength="360"
            style={{ transform: `rotate(${starts[i]! + WHEEL.cap}deg)`, strokeDasharray: `${span - 2 * WHEEL.cap} 360` }}
          />
        ))}
        {angles.map((angle, n) => (
          <g key={angle} style={{ transform: `rotate(${angle}deg)` }}>
            <g className="place" style={{ animationDelay: `${(n / angles.length - 1) * 1800}ms` }}>
              <line x1={WHEEL.branch} x2={WHEEL.twigTo} />
              <circle cx={WHEEL.band} r="6" />
            </g>
          </g>
        ))}
      </svg>
      <p>{text}</p>
    </div>
  );
}
