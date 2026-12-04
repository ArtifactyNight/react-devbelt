import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";

import { spring } from "../../ui/vendor/fluid-functionalism/springs";
import { frameLoaded, setFrame } from "./store";

const FRAME_PADDING = { x: 32, top: 24, bottom: 88 };
const FRAME_RADIUS = 12;
// critically damped: an overshoot would lay the framed page out past its target width
const TRAVEL = { type: "spring" as const, visualDuration: spring.slow.duration, bounce: 0 };

type Area = { w: number; h: number };

export type FramedDevice = { label: string; width: number; height: number; src: string };

const readArea = (): Area => ({ w: window.innerWidth, h: window.innerHeight });

export function useWindowArea(): Area {
  const [area, setArea] = useState(readArea);
  useEffect(() => {
    const update = () => setArea(readArea());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return area;
}

/** How far the Frame is scaled down to fit the window. */
export const fitScale = (area: Area, width: number, height: number) =>
  Math.min(
    1,
    (area.w - FRAME_PADDING.x) / width,
    (area.h - FRAME_PADDING.top - FRAME_PADDING.bottom) / height,
  );

/**
 * The device Frame. Switching devices resizes the iframe for real on every animation step, so
 * the framed page reflows and its breakpoints change on the way. Leaving travels back to the
 * full window, then calls `onLeft`. Window resizes and reduced motion apply at once.
 */
export function DeviceFrame({
  device,
  leaving,
  area,
  fromFull,
  onLeft,
}: {
  device: FramedDevice;
  leaving: boolean;
  area: Area;
  fromFull: boolean;
  onLeft: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const full = { width: area.w, height: area.h, scale: 1, top: 0, radius: 0 };
  const target = leaving
    ? full
    : {
        width: device.width,
        height: device.height,
        scale: fitScale(area, device.width, device.height),
        top: FRAME_PADDING.top,
        radius: FRAME_RADIUS,
      };
  const [initial] = useState(() => (fromFull ? full : target));

  const width = useMotionValue(initial.width);
  const height = useMotionValue(initial.height);
  const scale = useMotionValue(initial.scale);
  const top = useMotionValue(initial.top);
  const radius = useMotionValue(initial.radius);
  const boxWidth = useTransform(() => width.get() * scale.get());
  const boxHeight = useTransform(() => height.get() * scale.get());
  const boxLeft = useTransform(() => -boxWidth.get() / 2);

  const lastArea = useRef(area);
  useLayoutEffect(() => {
    const resized = lastArea.current !== area;
    lastArea.current = area;
    const steps = [
      [width, target.width],
      [height, target.height],
      [scale, target.scale],
      [top, target.top],
      [radius, target.radius],
    ] as const;
    if (resized || reduceMotion) {
      for (const [value, to] of steps) value.jump(to);
      if (leaving) onLeft();
      return;
    }
    let superseded = false;
    // a new animation on a value takes over from the running one and keeps its velocity
    const running = steps.map(([value, to]) => animate(value, to, TRAVEL));
    if (leaving) {
      void Promise.all(running).then(() => {
        if (!superseded) onLeft();
      });
    }
    return () => {
      superseded = true;
    };
  }, [leaving, target.width, target.height, area, reduceMotion, onLeft]);

  return (
    <div className="fixed inset-0 z-[9000] overflow-hidden bg-surface-raised">
      <motion.div
        className="absolute top-0 left-1/2 overflow-hidden bg-page shadow-2xl ring-1 ring-line-strong"
        style={{ width: boxWidth, height: boxHeight, x: boxLeft, y: top, borderRadius: radius }}
      >
        <motion.iframe
          ref={setFrame}
          onLoad={frameLoaded}
          title={`${device.label} viewport`}
          src={device.src}
          className="block border-0 bg-page"
          style={{ width, height, scale, originX: 0, originY: 0 }}
        />
      </motion.div>
    </div>
  );
}
