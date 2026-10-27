'use client';

import { useEffect, useState, type RefObject } from 'react';

export function LessonTrail({
  container,
  layoutKey,
  completed,
}: {
  container: RefObject<HTMLDivElement | null>;
  layoutKey: string;
  completed: string[];
}) {
  const [paths, setPaths] = useState<{ path: string; done: boolean }[]>([]);
  useEffect(() => {
    const grid = container.current;
    if (!grid) return;
    function measure() {
      if (!grid) return;
      const bounds = grid.getBoundingClientRect();
      const nodes = Array.from(grid.querySelectorAll<HTMLButtonElement>('.lesson-launch')).map(
        (node) => {
          const rect = node.getBoundingClientRect();
          return {
            x: rect.left + rect.width / 2 - bounds.left,
            y: rect.top + rect.height / 2 - bounds.top,
            id: node.id.replace('lesson-trigger-', ''),
          };
        },
      );
      setPaths(
        nodes.slice(1).map((end, i) => {
          const start = nodes[i];
          let path = `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
          if (Math.abs(end.y - start.y) > 10) {
            const direction = start.x > bounds.width / 2 ? 1 : -1;
            const edge = direction === 1 ? bounds.width - 4 : 4;
            const bend = 16;
            path = `M ${start.x} ${start.y} H ${edge - direction * bend} Q ${edge} ${start.y} ${edge} ${start.y + bend} V ${end.y - bend} Q ${edge} ${end.y} ${edge - direction * bend} ${end.y} H ${end.x}`;
          }
          return { path, done: completed.includes(start.id) && completed.includes(end.id) };
        }),
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    grid.querySelectorAll('.lesson-tile').forEach((tile) => observer.observe(tile));
    return () => observer.disconnect();
  }, [container, layoutKey, completed]);
  return (
    <svg className="lesson-trail" aria-hidden="true">
      {paths.map(({ path, done }, i) => (
        <g key={i} className={done ? 'done' : ''}>
          <path className="trail-base" d={path} />
          <path className="trail-dashes" d={path} />
        </g>
      ))}
    </svg>
  );
}
