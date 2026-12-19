// Mixed-typeface headline: some letters in a pixel font, the rest in a wide grotesk,
// like the reference deck ("Что Я могу пРедложИть").
// Deterministic pattern so server and client render the same.
export function Mix({ text, className = "" }: { text: string; className?: string }) {
  let n = 0;
  return (
    <span className={`mix ${className}`}>
      {text.split("").map((ch, i) => {
        if (ch === " " || ch === "\n") return ch === "\n" ? <br key={i} /> : <span key={i}> </span>;
        n++;
        const pixel = n % 3 === 0 || n % 7 === 1;
        return (
          <span key={i} className={pixel ? "px" : "gr"}>
            {ch}
          </span>
        );
      })}
    </span>
  );
}
