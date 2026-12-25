import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Smooth wheel scrolling in step with GSAP. Touch keeps the native scroll. */
export const useSmoothScroll = () => {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const lenis = new Lenis({ lerp: 0.1, anchors: true });
    const update = (time: number) => lenis.raf(time * 1000);
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(update);
      lenis.destroy();
    };
  }, []);
};

/**
 * Page progress shared with the 3D scene. Plain object on purpose: it changes
 * every frame and must never trigger a React render.
 */
export const progress: Record<string, number> = {};

/** Writes 0..1 into `progress[name]` while `element` crosses the viewport. */
export const trackProgress = (
  name: string,
  element: Element,
  range: { start?: string; end?: string } = {}
) => {
  progress[name] = 0;
  const trigger = ScrollTrigger.create({
    trigger: element,
    start: range.start ?? 'top bottom',
    end: range.end ?? 'bottom top',
    onUpdate: (self) => {
      progress[name] = self.progress;
    },
    onRefresh: (self) => {
      progress[name] = self.progress;
    },
  });
  return () => trigger.kill();
};
