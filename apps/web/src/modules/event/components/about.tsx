'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { TextButton } from '@/common/components/text-button';

export const About = ({ text, title = 'About' }: { text: string; title?: string }) => {
  const id = useId();
  const textElement = useRef<HTMLParagraphElement>(null);
  const [isUnfolded, setIsUnfolded] = useState(false);
  const [isLong, setIsLong] = useState(false);
  useEffect(() => {
    if (!textElement.current || isUnfolded) {
      return;
    }
    // How many lines it takes depends on the width, which only the page knows
    const watcher = new ResizeObserver(
      ([entry]) => entry && setIsLong(entry.target.scrollHeight > entry.target.clientHeight + 1),
    );
    watcher.observe(textElement.current);
    return () => watcher.disconnect();
  }, [isUnfolded]);
  return (
    <section aria-labelledby={id} className="mt-10 max-w-[40rem]">
      <h2 id={id} className="text-2xl font-bold tracking-[-0.02em]">
        {title}
      </h2>
      <p
        ref={textElement}
        className={`mt-3 text-lg leading-relaxed break-words whitespace-pre-line ${isUnfolded ? '' : 'line-clamp-6'}`}
      >
        {text}
      </p>
      {isLong && (
        <TextButton
          aria-expanded={isUnfolded}
          aria-describedby={id}
          onClick={() => setIsUnfolded(!isUnfolded)}
        >
          {isUnfolded ? 'Read less' : 'Read more'}
        </TextButton>
      )}
    </section>
  );
};
