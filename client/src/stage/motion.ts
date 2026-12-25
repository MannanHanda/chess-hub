/** Ways to get from 0 to 1. */
export const ease = {
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2),
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t * t,
  /** Falls, then bounces a little. */
  land: (t: number) => {
    if (t < 0.62) return (t / 0.62) ** 2;
    if (t < 0.86) return 1 - 0.07 * (1 - ((t - 0.74) / 0.12) ** 2);
    return 1 - 0.015 * (1 - ((t - 0.93) / 0.07) ** 2);
  },
};
export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

interface Job { wait: number; past: number; lasts: number; step(share: number): void; done?: (() => void) | undefined; name?: string | undefined }

/** Everything in a scene that is on its way somewhere. A new job with the same name replaces the old one. */
export class Motion {
  private jobs: Job[] = [];
  run(lasts: number, step: (share: number) => void, { wait = 0, done, name }: { wait?: number; done?: () => void; name?: string } = {}) {
    if (name) this.stop(name);
    this.jobs.push({ wait, past: 0, lasts, step, done, name });
  }
  stop(name: string) { this.jobs = this.jobs.filter((job) => job.name !== name); }
  busy(name: string) { return this.jobs.some((job) => job.name === name); }
  clear() { this.jobs = []; }
  forward(seconds: number) {
    const finished: Job[] = [];
    for (const job of this.jobs) {
      if (job.wait > 0) { job.wait -= seconds; if (job.wait > 0) continue; }
      job.past += seconds;
      job.step(clamp(job.past / job.lasts));
      if (job.past >= job.lasts) finished.push(job);
    }
    if (finished.length === 0) return;
    this.jobs = this.jobs.filter((job) => !finished.includes(job));
    for (const job of finished) job.done?.();
  }
}
