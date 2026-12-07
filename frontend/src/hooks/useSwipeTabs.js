import { useRef, useState } from 'react';

export function useSwipeTabs({ tabs, activeTab, onChangeTab, disabled = false }) {
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const touchStart = useRef({ x: 0, y: 0, time: 0 });
  const axisLock = useRef(null); // 'x' | 'y' | null

  const currentIndex = Math.max(0, tabs.indexOf(activeTab));

  const shouldIgnoreTarget = (target) => {
    if (!target) return false;
    return Boolean(
      target.closest('input, textarea, select, [data-no-swipe="true"]')
    );
  };

  const onTouchStart = (e) => {
    if (disabled || e.touches.length !== 1 || shouldIgnoreTarget(e.target)) return;
    const touch = e.touches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    axisLock.current = null;
    setIsDragging(false);
  };

  const onTouchMove = (e) => {
    if (disabled || e.touches.length !== 1 || touchStart.current.time === 0) return;

    const touch = e.touches[0];
    const dx = touch.clientX - touchStart.current.x;
    const dy = touch.clientY - touchStart.current.y;

    // Decide horizontal vs vertical after 12px of movement
    // 0.75 ratio allows natural diagonal thumb swipes (high-to-low)
    if (!axisLock.current) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      axisLock.current = Math.abs(dx) >= Math.abs(dy) * 0.75 ? 'x' : 'y';
    }

    if (axisLock.current !== 'x') return;

    // Subtle rubber-band resistance at the first and last tab
    const isAtStartEdge = currentIndex === 0 && dx > 0;
    const isAtEndEdge = currentIndex === tabs.length - 1 && dx < 0;
    const dampedDx = isAtStartEdge || isAtEndEdge ? dx * 0.22 : dx;

    setIsDragging(true);
    setDragOffset(dampedDx);
  };

  const onTouchEnd = () => {
    if (axisLock.current === 'x') {
      const elapsed = Math.max(Date.now() - touchStart.current.time, 1);
      const velocity = Math.abs(dragOffset) / elapsed;
      const threshold = window.innerWidth * 0.2;

      const passedThreshold =
        Math.abs(dragOffset) > threshold || (velocity > 0.35 && Math.abs(dragOffset) > 30);

      if (passedThreshold) {
        if (dragOffset < 0 && currentIndex < tabs.length - 1) {
          onChangeTab(tabs[currentIndex + 1]);
        } else if (dragOffset > 0 && currentIndex > 0) {
          onChangeTab(tabs[currentIndex - 1]);
        }
      }
    }

    touchStart.current.time = 0;
    axisLock.current = null;
    setIsDragging(false);
    setDragOffset(0);
  };

  return {
    swipeHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
    trackStyle: {
      transform: `translate3d(calc(-${currentIndex * 100}% + ${dragOffset}px), 0, 0)`,
      transition: isDragging
        ? 'none'
        : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
    },
  };
}