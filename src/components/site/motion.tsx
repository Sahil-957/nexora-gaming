"use client";

import { useEffect, useRef, useState } from "react";
import {
  MotionConfig,
  animate,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { cn } from "@/lib/utils";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Honours the visitor's "reduce motion" setting for every animation below:
 * movement is skipped and only gentle fades remain. Doing it here (rather
 * than branching in each component) keeps server and client markup identical.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Fades and lifts its children into place the first time they scroll into view. */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 28,
  as = "div",
  immediate = false,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  as?: "div" | "li" | "section" | "article";
  /** Animate on mount (above the fold) instead of when scrolled into view. */
  immediate?: boolean;
}) {
  const Component = motion[as];
  return (
    <Component
      className={className}
      initial={{ opacity: 0, y }}
      {...(immediate
        ? { animate: { opacity: 1, y: 0 } }
        : { whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "0px 0px -12% 0px" } })}
      transition={{ duration: 0.8, delay, ease: EASE }}
    >
      {children}
    </Component>
  );
}

/** Reveals a heading word by word, each rising out of a clipped line. */
export function SplitHeading({
  text,
  className,
  as: Tag = "h2",
  immediate = false,
}: {
  text: string;
  className?: string;
  as?: "h1" | "h2" | "h3";
  /** Animate on mount (for the hero) instead of when scrolled into view. */
  immediate?: boolean;
}) {
  const words = text.split(" ");
  return (
    <Tag className={className} aria-label={text}>
      {words.map((word, index) => (
        <span key={`${word}-${index}`} aria-hidden className="inline-block overflow-hidden pb-[0.12em] align-bottom">
          <motion.span
            className="inline-block"
            initial={{ y: "110%" }}
            {...(immediate
              ? { animate: { y: 0 } }
              : { whileInView: { y: 0 }, viewport: { once: true, margin: "0px 0px -10% 0px" } })}
            transition={{ duration: 0.9, delay: 0.05 + index * 0.06, ease: EASE }}
          >
            {word}
            {index < words.length - 1 ? "\u00A0" : ""}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

/** Counts up to a real number when it scrolls into view. */
export function Counter({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!inView || reduce) return;
    const controls = animate(0, value, {
      duration: 1.4,
      ease: EASE,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [inView, reduce, value]);

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {display}
    </span>
  );
}

/** Pulls its child slightly toward the pointer. Inert on touch and reduced motion. */
export function Magnetic({ children, strength = 0.3 }: { children: React.ReactNode; strength?: number }) {
  const reduce = useReducedMotion();
  const x = useSpring(0, { stiffness: 220, damping: 18, mass: 0.4 });
  const y = useSpring(0, { stiffness: 220, damping: 18, mass: 0.4 });

  return (
    <motion.span
      className="inline-flex"
      style={{ x, y }}
      onPointerMove={(event) => {
        if (reduce || event.pointerType !== "mouse") return;
        const rect = event.currentTarget.getBoundingClientRect();
        x.set((event.clientX - rect.left - rect.width / 2) * strength);
        y.set((event.clientY - rect.top - rect.height / 2) * strength);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.span>
  );
}

/** Card that tilts in 3D toward the pointer, with a light that follows it. */
export function TiltCard({
  children,
  className,
  max = 9,
}: {
  children: React.ReactNode;
  className?: string;
  max?: number;
}) {
  const reduce = useReducedMotion();
  const rx = useSpring(0, { stiffness: 180, damping: 20 });
  const ry = useSpring(0, { stiffness: 180, damping: 20 });
  const gx = useMotionValue(50);
  const gy = useMotionValue(0);
  const glow = useMotionTemplate`radial-gradient(22rem circle at ${gx}% ${gy}%, oklch(1 0 0 / 14%), transparent 60%)`;
  const [active, setActive] = useState(false);

  return (
    <div className={cn("[perspective:1000px]", className)}>
      <motion.div
        className="relative h-full [transform-style:preserve-3d]"
        style={{ rotateX: rx, rotateY: ry }}
        onPointerMove={(event) => {
          if (reduce || event.pointerType !== "mouse") return;
          const rect = event.currentTarget.getBoundingClientRect();
          const px = (event.clientX - rect.left) / rect.width;
          const py = (event.clientY - rect.top) / rect.height;
          ry.set((px - 0.5) * 2 * max);
          rx.set((0.5 - py) * 2 * max);
          gx.set(px * 100);
          gy.set(py * 100);
          setActive(true);
        }}
        onPointerLeave={() => {
          rx.set(0);
          ry.set(0);
          setActive(false);
        }}
      >
        {children}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
          style={{ background: glow, opacity: active ? 1 : 0 }}
        />
      </motion.div>
    </div>
  );
}

/** Moves its children vertically as the section scrolls past (depth parallax). */
export function Parallax({
  children,
  className,
  distance = 60,
}: {
  children: React.ReactNode;
  className?: string;
  distance?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [distance, -distance]);
  return (
    <motion.div ref={ref} className={className} style={{ y }}>
      {children}
    </motion.div>
  );
}

/** A vertical line that fills as its container scrolls through the viewport. */
export function ScrollProgressLine({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 55%"] });
  const scaleY = useSpring(scrollYProgress, { stiffness: 120, damping: 28 });
  return (
    <div ref={ref} aria-hidden className={cn("relative w-px bg-line", className)}>
      <motion.div className="absolute inset-0 origin-top bg-gradient-to-b from-volt to-signal" style={{ scaleY }} />
    </div>
  );
}

/** Endless horizontal ticker. Pauses on hover; static under reduced motion. */
export function Marquee({ items, className }: { items: string[]; className?: string }) {
  if (items.length === 0) return null;
  // Repeat short lists so the strip always overflows the viewport.
  const repeated = Array.from({ length: Math.max(2, Math.ceil(14 / items.length)) }, () => items).flat();
  const strip = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 items-center">
      {repeated.map((item, index) => (
        <li key={`${item}-${index}`} className="flex items-center">
          <span className="display px-6 text-2xl sm:px-8 sm:text-4xl">{item}</span>
          <span className="size-2.5 rotate-45 bg-volt shadow-[2px_2px_0_0_var(--drop)]" />
        </li>
      ))}
    </ul>
  );
  return (
    <div className={cn("group overflow-hidden", className)}>
      <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused]">
        {strip(false)}
        {strip(true)}
      </div>
    </div>
  );
}
