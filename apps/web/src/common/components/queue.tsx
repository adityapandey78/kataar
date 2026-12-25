/**
 * The brand's one motif: a line of people, drawn as strokes, that shortens from the back. Everything that counts down
 * is drawn with it. Decorative, so the same value must also be written as text.
 */
export const Queue = ({
  total,
  left,
  className = '',
}: {
  total: number;
  left: number;
  className?: string;
}) => {
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${total * 6 - 3} 20`}
      preserveAspectRatio="none"
      className={`h-5 w-full ${className}`}
    >
      {Array.from({ length: total }, (_, place) => (
        <rect
          key={place}
          x={place * 6}
          width="3"
          y={place < left ? 0 : 14}
          height={place < left ? 20 : 6}
          fill="currentColor"
          opacity={place < left ? 1 : 0.35}
        />
      ))}
    </svg>
  );
};
