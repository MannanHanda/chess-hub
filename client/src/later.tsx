import { useEffect, useState, type ComponentType, type ReactNode } from "react";

/**
 * A component whose code is fetched when it is first shown, or earlier with "load".
 * React's own "lazy" keeps its placeholder up for at least 300 ms, even when the code arrives in 10.
 */
export function later<Props extends object>(fetchCode: () => Promise<{ default: ComponentType<Props> }>, placeholder: ReactNode) {
  let Ready: ComponentType<Props> | null = null;
  const load = async () => { Ready = (await fetchCode()).default; };
  function Later(props: Props) {
    const [, redraw] = useState(0);
    const [failure, setFailure] = useState<unknown>(null);
    useEffect(() => {
      if (Ready) return;
      let here = true;
      load().then(() => { if (here) redraw(1); }, (error: unknown) => { if (here) setFailure(error); });
      return () => { here = false; };
    }, []);
    if (failure) throw failure;
    return Ready ? <Ready {...props} /> : placeholder;
  }
  return Object.assign(Later, { load });
}
