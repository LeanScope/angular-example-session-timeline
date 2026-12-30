export interface TimeWindow {
  start: number;
  end: number;
}

/**
 * The window `scale` times as long (within `limits`) in which `pivot` keeps its place. A pivot
 * outside the window comes to its middle: around it, zooming in would only push it further away.
 */
export function zoomAround(
  window: TimeWindow,
  pivot: number,
  scale: number,
  limits: { min: number; max: number },
): TimeWindow {
  const length = window.end - window.start;
  const next = Math.min(limits.max, Math.max(limits.min, length * scale));
  const inside = pivot >= window.start && pivot <= window.end;
  const share = inside && length > 0 ? (pivot - window.start) / length : 0.5;
  const start = pivot - share * next;
  return { start, end: start + next };
}

/**
 * How much longer (over 1) or shorter the window gets by a turn of the wheel or a step of a pinch;
 * back and forth cancel out. `wheelDelta` (120 a notch), where the browser has it, gives a pinch
 * its usual speed: its `deltaY` is only a few pixels a step.
 */
export function wheelScale(event: { deltaY: number; wheelDelta?: number }): number {
  const notches = event.wheelDelta ? -event.wheelDelta / 120 : event.deltaY / 100;
  return 1.2 ** Math.max(-3, Math.min(3, notches));
}
