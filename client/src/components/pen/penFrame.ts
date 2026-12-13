type FrameScheduler = { request: (run: () => void) => number; cancel: (id: number) => void };

export function createInkBatch<T>(run: (batch: T[]) => void, scheduler: FrameScheduler = {
  request: callback => requestAnimationFrame(callback),
  cancel: id => cancelAnimationFrame(id),
}) {
  let pending: T[] = [];
  let frame: number | null = null;

  function flush() {
    frame = null;
    if (!pending.length) return;
    const batch = pending;
    pending = [];
    run(batch);
  }

  return {
    enqueue(samples: T[]) {
      if (!samples.length) return;
      pending.push(...samples);
      if (frame === null) frame = scheduler.request(flush);
    },
    drain() {
      if (frame !== null) scheduler.cancel(frame);
      flush();
    },
    clear() {
      if (frame !== null) scheduler.cancel(frame);
      frame = null;
      pending = [];
    },
  };
}
