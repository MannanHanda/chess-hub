import { setSounds, useSounds } from "../sound.ts";

export function SoundSwitch() {
  const on = useSounds();
  return <label className="switch"><input type="checkbox" checked={on} onChange={(event) => setSounds(event.target.checked)} /> Sounds</label>;
}
