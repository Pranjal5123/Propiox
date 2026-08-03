import { useEffect, useState } from 'react';

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

/**
 * Animate a number from 0 to target on mount / when target changes.
 * @param {number} target - Final value
 * @param {{ duration?: number, enabled?: boolean, decimals?: number }} options
 */
export default function useCountUp(target, { duration = 1000, enabled = true, decimals = 0 } = {}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setDisplay(0);
      return undefined;
    }

    const end = Number(target) || 0;
    if (end === 0) {
      setDisplay(0);
      return undefined;
    }

    let startTime = null;
    let frameId = null;

    const tick = (timestamp) => {
      if (startTime === null) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const current = end * easeOutCubic(progress);

      setDisplay(
        decimals > 0 ? Number(current.toFixed(decimals)) : Math.round(current)
      );

      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplay(end);
      }
    };

    setDisplay(0);
    frameId = requestAnimationFrame(tick);

    return () => {
      if (frameId !== null) cancelAnimationFrame(frameId);
    };
  }, [target, duration, enabled, decimals]);

  return display;
}
