import { useEffect, useRef, useState } from "react";
import { formatNumber } from "../format.ts";

const COUNT_MS = 1000;
const whole = (value: number) => formatNumber(Math.round(value));
const isStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What each named number last showed, so coming back to a page doesn't count it all over again. */
const shownBefore = new Map<string, number>();

interface Props {
  to: number;
  /** Where to start the first time. A rating starts from the old rating, not from nothing. */
  from?: number;
  name?: string;
  write?(value: number): string;
}

/** A number that moves to its value once it is on screen. Screen readers get the final number straight away. */
export function Count({ to, from = 0, name, write = whole }: Props) {
  const [shown, setShown] = useState(() => (isStill() ? to : ((name === undefined ? undefined : shownBefore.get(name)) ?? from)));
  const current = useRef(shown);
  const words = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const begin = current.current;
    const show = (value: number) => { current.current = value; setShown(value); };
    if (name) shownBefore.set(name, to);
    if (begin === to) return;
    let frame = 0;
    let started = 0;
    const step = (time: number) => {
      started ||= time;
      const done = isStill() ? 1 : Math.min(1, (time - started) / COUNT_MS);
      show(done === 1 ? to : begin + (to - begin) * (1 - (1 - done) ** 4)); // fast at first, then settling
      if (done < 1) frame = requestAnimationFrame(step);
    };
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return;
      seen.disconnect();
      frame = requestAnimationFrame(step);
    });
    seen.observe(words.current!);
    return () => { seen.disconnect(); cancelAnimationFrame(frame); };
  }, [to, name]);
  return <><span ref={words} aria-hidden="true">{write(shown)}</span><span className="sr">{write(to)}</span></>;
}
