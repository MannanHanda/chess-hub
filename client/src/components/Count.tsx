import { useEffect, useState } from "react";
import { formatNumber } from "../format.ts";

const COUNT_MS = 1100;

/** A number that counts up to its value once. Screen readers get the final number straight away. A rating is written without a comma. */
export function Count({ to, rating = false }: { to: number; rating?: boolean }) {
  const write = rating ? String : formatNumber;
  const [part, setPart] = useState(() => (matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0));
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let started = 0;
    const step = (time: number) => {
      started ||= time;
      const done = Math.min(1, (time - started) / COUNT_MS);
      setPart(1 - (1 - done) ** 4); // fast at first, then settling
      if (done < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <><span aria-hidden="true">{write(Math.round(to * part))}</span><span className="sr">{write(to)}</span></>;
}
