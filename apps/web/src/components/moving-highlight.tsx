'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

type Bounds = { x: number; y: number; width: number; height: number };

/** One background follows the selected control, including wrapped rows and locale changes. */
export function MovingHighlight({
  as: Tag = 'div',
  className,
  label,
  activeKey,
  children,
}: {
  as?: 'div' | 'nav';
  className: string;
  label: string;
  activeKey: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState<Bounds | null>(null);

  useLayoutEffect(() => {
    const group = root.current;
    if (!group) return;
    let disposed = false;
    function measure() {
      if (disposed || !group) return;
      const selected = group.querySelector<HTMLElement>('[data-active="true"]');
      if (!selected || !group.getClientRects().length) {
        setBounds(null);
        return;
      }
      const next = {
        x: selected.offsetLeft,
        y: selected.offsetTop,
        width: selected.offsetWidth,
        height: selected.offsetHeight,
      };
      setBounds((prev) =>
        prev &&
        Object.keys(next).every((key) => prev[key as keyof Bounds] === next[key as keyof Bounds])
          ? prev
          : next,
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(group);
    group.querySelectorAll('[data-active]').forEach((item) => observer.observe(item));
    void document.fonts.ready.then(measure);
    return () => {
      disposed = true;
      observer.disconnect();
    };
  }, [activeKey, children]);

  return (
    <Tag
      ref={root}
      className={`${className} motion-group`}
      role={Tag === 'nav' ? undefined : 'group'}
      aria-label={label}
      data-motion-ready={!!bounds}
    >
      {children}
      {bounds && (
        <span
          className="moving-highlight"
          aria-hidden="true"
          style={{
            width: bounds.width,
            height: bounds.height,
            transform: `translate(${bounds.x}px, ${bounds.y}px)`,
          }}
        />
      )}
    </Tag>
  );
}
