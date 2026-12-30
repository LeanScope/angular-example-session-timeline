import { wheelScale, zoomAround } from './zoom-around';

const limits = { min: 10, max: 1000 };

describe('zoomAround', () => {
  it('keeps the pivot at its place in the window, zooming in and out', () => {
    expect(zoomAround({ start: 0, end: 100 }, 80, 0.5, limits)).toEqual({ start: 40, end: 90 });
    expect(zoomAround({ start: 40, end: 90 }, 80, 2, limits)).toEqual({ start: 0, end: 100 });
  });

  it('brings a pivot outside the window to its middle', () => {
    expect(zoomAround({ start: 0, end: 100 }, 300, 0.5, limits)).toEqual({ start: 275, end: 325 });
  });

  it('stands still at the limits', () => {
    expect(zoomAround({ start: 0, end: 10 }, 2, 0.5, limits)).toEqual({ start: 0, end: 10 });
    expect(zoomAround({ start: 0, end: 1000 }, 200, 2, limits)).toEqual({ start: 0, end: 1000 });
  });
});

describe('wheelScale', () => {
  it('shortens the window up, lengthens it down, and back and forth cancel out', () => {
    const up = wheelScale({ deltaY: -100, wheelDelta: 120 });
    expect(up).toBeLessThan(1);
    expect(up * wheelScale({ deltaY: 100 })).toBeCloseTo(1);
  });
});
