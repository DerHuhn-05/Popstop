// Popi, das Popcorn-Maskottchen: ein Haufen Popcorn mit zwei Augen. Dasselbe Wesen erscheint bei leeren Listen und führt durch die Tour.
// mood: 'idle' blinzelt ab und zu, 'wave' hüpft kurz (Begrüßung), 'happy' lächelt.
export type Mood = 'idle' | 'wave' | 'happy';

export function Mascot({ size = 96, mood = 'idle', className = '' }: { size?: number; mood?: Mood; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className={`mascot mascot-${mood} ${className}`}>
      <g fill="var(--butter)">
        <circle cx="24" cy="26" r="12" />
        <circle cx="40" cy="24" r="11" />
        <circle cx="32" cy="38" r="13" />
        <circle cx="19" cy="41" r="8" />
        <circle cx="45" cy="40" r="8" />
      </g>
      <g fill="var(--ink)" className="mascot-eyes">
        <circle cx="28" cy="33" r="2.2" />
        <circle cx="37" cy="33" r="2.2" />
      </g>
      {mood === 'happy' && <path d="M29 39c1.8 2 4.2 2 6 0" fill="none" stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" />}
    </svg>
  );
}
