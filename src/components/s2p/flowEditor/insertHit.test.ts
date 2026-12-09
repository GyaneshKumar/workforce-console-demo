import { describe, expect, it } from 'vitest';
import { distToPolyline, INSERT_CORRIDOR_PX, pickInsertTarget, type InsertTarget } from './insertHit';

// Two horizontal connectors 100 px apart, each 200 px long; the second has a bend down at its end.
const a: InsertTarget = { id: 'a', points: [{ x: 0, y: 0 }, { x: 200, y: 0 }] };
const b: InsertTarget = { id: 'b', points: [{ x: 0, y: 100 }, { x: 200, y: 100 }, { x: 200, y: 160 }] };

describe('insert on a connector: the 16 px corridor', () => {
  it('measures the distance to the nearest segment', () => {
    expect(distToPolyline({ x: 50, y: 5 }, a.points)).toBe(5);
    expect(distToPolyline({ x: 205, y: 150 }, b.points)).toBe(5);
    expect(distToPolyline({ x: 0, y: 0 }, [])).toBe(Infinity);
  });

  it('counts a centre up to 8 px either side of the line, and not beyond', () => {
    expect(INSERT_CORRIDOR_PX).toBe(16);
    expect(pickInsertTarget({ x: 100, y: 8 }, [a, b])).toBe('a');
    expect(pickInsertTarget({ x: 100, y: -8 }, [a, b])).toBe('a');
    expect(pickInsertTarget({ x: 100, y: 9 }, [a, b])).toBeNull();
    expect(pickInsertTarget({ x: 100, y: 50 }, [a, b])).toBeNull();
  });

  it('runs the whole path, to its last point where the arrowhead is', () => {
    expect(pickInsertTarget({ x: 2, y: 3 }, [a, b])).toBe('a');
    expect(pickInsertTarget({ x: 198, y: 2 }, [a, b])).toBe('a');
    expect(pickInsertTarget({ x: 206, y: 158 }, [a, b])).toBe('b');
  });

  it('picks the nearer line when two corridors meet', () => {
    const c: InsertTarget = { id: 'c', points: [{ x: 0, y: 10 }, { x: 200, y: 10 }] };
    expect(pickInsertTarget({ x: 100, y: 4 }, [a, c])).toBe('a');
    expect(pickInsertTarget({ x: 100, y: 6 }, [a, c])).toBe('c');
  });

  it('counts the label: a centre on it picks the label\'s connector, however far from the line', () => {
    const label = { left: 60, top: 85, right: 140, bottom: 115 };
    expect(pickInsertTarget({ x: 62, y: 87 }, [a, b], [label])).toBe('b');
    expect(pickInsertTarget({ x: 100, y: 50 }, [a, b], [label])).toBeNull();
  });

  it('ignores a label far from every line', () => {
    const stray = { left: 500, top: 500, right: 540, bottom: 520 };
    expect(pickInsertTarget({ x: 510, y: 510 }, [a, b], [stray])).toBeNull();
  });
});
