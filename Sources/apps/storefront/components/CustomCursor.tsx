'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

export default function CustomCursor() {
  const pathname = usePathname();
  const cursorRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const isStaff = pathname?.startsWith('/backoffice') || pathname?.startsWith('/login');
    if (isStaff) {
      document.body.classList.add('backoffice-active');
    } else {
      document.body.classList.remove('backoffice-active');
    }
  }, [pathname]);

  useEffect(() => {
    if (pathname?.startsWith('/backoffice') || pathname?.startsWith('/login')) {
      return;
    }

    // Only run on non-touch devices
    if (typeof window === 'undefined' || window.matchMedia('(pointer: coarse)').matches) {
      return;
    }

    const cursor = cursorRef.current;
    const dot = dotRef.current;
    if (!cursor || !dot) return;

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let cursorX = mouseX;
    let cursorY = mouseY;
    let isHovering = false;
    let isClicking = false;
    let isRunning = false;
    let animationId: number = 0;

    const render = () => {
      const dx = mouseX - cursorX;
      const dy = mouseY - cursorY;

      cursorX += dx * 0.18;
      cursorY += dy * 0.18;

      const scale = isClicking ? 0.85 : isHovering ? 1.5 : 1;
      cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0) translate(-50%, -50%) scale(${scale})`;

      // Only continue loop if still converging or transforming; pause on idle to save CPU/battery
      if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
        animationId = requestAnimationFrame(render);
      } else {
        isRunning = false;
      }
    };

    const requestTick = () => {
      if (!isRunning) {
        isRunning = true;
        animationId = requestAnimationFrame(render);
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;

      dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0) translate(-50%, -50%)`;
      requestTick();
    };

    const onMouseDown = () => {
      isClicking = true;
      requestTick();
    };

    const onMouseUp = () => {
      isClicking = false;
      requestTick();
    };

    // Listen for interactive elements
    const handleMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const interactive = target.closest('button, a, input, [role="button"], label, .interactive-elem');
      if (interactive) {
        isHovering = true;
        cursor.classList.add('cursor-hover-active');
        cursor.style.borderColor = '#1E3F32';
        cursor.style.backgroundColor = 'rgba(30, 63, 50, 0.08)';
      } else {
        isHovering = false;
        cursor.classList.remove('cursor-hover-active');
        cursor.style.borderColor = 'rgba(17, 22, 20, 0.4)';
        cursor.style.backgroundColor = 'transparent';
      }
      requestTick();
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mousedown', onMouseDown, { passive: true });
    window.addEventListener('mouseup', onMouseUp, { passive: true });
    document.addEventListener('mouseover', handleMouseOver, { passive: true });

    requestTick();

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('mouseover', handleMouseOver);
      cancelAnimationFrame(animationId);
      isRunning = false;
    };
  }, [pathname]);

  if (pathname?.startsWith('/backoffice') || pathname?.startsWith('/login')) {
    return null;
  }

  return (
    <>
      <div
        ref={cursorRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 w-9 h-9 rounded-full border border-swiss-dark/40 z-[9999] transition-[border-color,background-color] duration-200 hidden md:block"
        style={{ willChange: 'transform' }}
      />
      <div
        ref={dotRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 w-1.5 h-1.5 rounded-full bg-swiss-dark z-[10000] hidden md:block"
        style={{ willChange: 'transform' }}
      />
    </>
  );
}
