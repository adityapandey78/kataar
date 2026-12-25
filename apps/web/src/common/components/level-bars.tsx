import { OUTING_LEVELS, type OutingLevel } from '@kataar/shared';

/** One to four bars. Its word always stands beside it, so whoever hears the page misses nothing. */
export const LevelBars = ({
  level,
  className = '',
}: {
  level: OutingLevel;
  className?: string;
}) => {
  const reached = OUTING_LEVELS.indexOf(level);
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 18"
      className={`h-4.5 w-5 flex-none fill-current ${className}`}
    >
      {OUTING_LEVELS.map((name, place) => (
        <rect
          key={name}
          x={place * 5.5}
          y={13 - place * 4.2}
          width="3.5"
          height={5 + place * 4.2}
          opacity={place <= reached ? undefined : 0.3}
        />
      ))}
    </svg>
  );
};
