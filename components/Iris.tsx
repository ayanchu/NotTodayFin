// Monochrome "eye" — the agent that sees. Pulses with the agent state.
export function Iris({ state }: { state: string }) {
  const rays = Array.from({ length: 120 }, (_, i) => i);
  return (
    <div className={`iris iris-${state}`}>
      <svg viewBox="0 0 200 200" aria-hidden>
        <defs>
          <radialGradient id="g" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000" />
            <stop offset="34%" stopColor="#000" />
            <stop offset="36%" stopColor="#9cc4ff" stopOpacity="0.9" />
            <stop offset="62%" stopColor="#3a5f8f" stopOpacity="0.6" />
            <stop offset="96%" stopColor="#0b0b0b" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="96" fill="url(#g)" />
        <g className="rays">
          {rays.map((i) => {
            const a = (i / rays.length) * Math.PI * 2;
            const r1 = 36 + ((i * 7) % 6);
            const r2 = 70 + ((i * 13) % 24);
            return (
              <line
                key={i}
                x1={(100 + Math.cos(a) * r1).toFixed(4)}
                y1={(100 + Math.sin(a) * r1).toFixed(4)}
                x2={(100 + Math.cos(a) * r2).toFixed(4)}
                y2={(100 + Math.sin(a) * r2).toFixed(4)}
                stroke="#e8f0ff"
                strokeOpacity={0.12 + ((i * 5) % 10) / 30}
                strokeWidth={0.6}
              />
            );
          })}
        </g>
        <circle className="pupil" cx="100" cy="100" r="33" fill="#000" />
        <circle cx="86" cy="86" r="6" fill="#fff" fillOpacity="0.85" />
        <circle cx="100" cy="100" r="96" fill="none" stroke="#2a2a2a" />
      </svg>
    </div>
  );
}
