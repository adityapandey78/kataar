'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { TextButton } from '@/common/components/text-button';

/** What the organizer wrote, as plain text. Folded after six lines, so that what comes next stays near. */
export const About = ({ text, title = 'About' }: { text: string; title?: string }) => {
  const id = useId();
  const words = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!words.current || open) {
      return;
    }
    // How many lines it takes depends on the width, which only the page knows
    const watcher = new ResizeObserver(
      ([entry]) => entry && setLong(entry.target.scrollHeight > entry.target.clientHeight + 1),
    );
    watcher.observe(words.current);
    return () => watcher.disconnect();
  }, [open]);
  return (
    <section aria-labelledby={id} className="mt-10 max-w-[40rem]">
      <h2 id={id} className="text-2xl font-bold tracking-[-0.02em]">
        {title}
      </h2>
      <p
        ref={words}
        className={`mt-3 text-lg leading-relaxed break-words whitespace-pre-line ${open ? '' : 'line-clamp-6'}`}
      >
        {text}
      </p>
      {long && (
        <TextButton aria-expanded={open} aria-describedby={id} onClick={() => setOpen(!open)}>
          {open ? 'Read less' : 'Read more'}
        </TextButton>
      )}
    </section>
  );
};
