import { useEffect, useRef } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { trackProgress } from './scroll';

/**
 * Registers a section as a chapter of the 3D journey and turns `data-on` on for
 * the children whose [data-from, data-to] range contains the current progress.
 */
export const useChapter = <T extends HTMLElement>(name: string, live: boolean, onProgress?: (p: number) => void) => {
  const ref = useRef<T>(null);
  const callback = useRef(onProgress);
  callback.current = onProgress;

  useEffect(() => {
    const element = ref.current;
    if (!element || !live) return;
    const stop = trackProgress(name, element, { start: 'top top', end: 'bottom top' });
    const cues = [...element.querySelectorAll<HTMLElement>('[data-from]')];
    const update = (self: ScrollTrigger) => {
      for (const cue of cues) {
        const on = self.progress >= Number(cue.dataset.from) && self.progress < Number(cue.dataset.to ?? 2);
        cue.toggleAttribute('data-on', on);
      }
      callback.current?.(self.progress);
    };
    const trigger = ScrollTrigger.create({ trigger: element, start: 'top top', end: 'bottom top', onUpdate: update, onRefresh: update });
    return () => {
      stop();
      trigger.kill();
    };
  }, [name, live]);
  return ref;
};
