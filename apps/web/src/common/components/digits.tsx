/** The display face has no fixed-width figures, so each digit gets its own cell and a changing number does not shiver. */
export const Digits = ({ children: text }: { children: string }) => {
  return (
    <>
      <span className="sr-only">{text}</span>
      {Array.from(text, (character, i) => (
        <span
          key={i}
          aria-hidden
          className={`inline-block text-center ${cellWidth(character)} ${i === 0 ? '!text-left' : ''}`}
        >
          {character}
        </span>
      ))}
    </>
  );
};

const cellWidth = (character: string): string => {
  if (character === ':') {
    return 'w-[0.29em]';
  }
  return character >= '0' && character <= '9' ? 'w-[0.53em]' : '';
};
