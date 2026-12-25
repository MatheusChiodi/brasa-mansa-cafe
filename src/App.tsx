import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { hasWebGL } from './lib/device';
import { prefersReducedMotion, useSmoothScroll } from './lib/scroll';
import { Footer, House, Menu } from './sections/Calm';
import { Order } from './sections/Order';
import { Grind, Hero, Pour, Roast } from './sections/Story';

const Stage = lazy(() => import('./scene/Stage'));

class SceneBoundary extends Component<{ onFail: () => void; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export const App = () => {
  // Without WebGL, or when the visitor asks for less motion, the story is told with stills.
  const [live, setLive] = useState(() => hasWebGL && !prefersReducedMotion());
  const [ready, setReady] = useState(false);
  const [covered, setCovered] = useState(false);
  const [ordering, setOrdering] = useState(false);
  useSmoothScroll();

  useEffect(() => {
    document.documentElement.dataset.mode = live ? 'live' : 'still';
    document.fonts.ready.then(() => ScrollTrigger.refresh());
    const footer = document.querySelector('footer');
    const order = document.querySelector('#pedido');
    if (!footer || !order) return;
    const footerWatch = new IntersectionObserver(([entry]) => setCovered(entry.intersectionRatio > 0.98), { threshold: [0, 0.98, 1] });
    const near = new Set<Element>();
    const orderWatch = new IntersectionObserver((entries) => {
      for (const entry of entries) near[entry.isIntersecting ? 'add' : 'delete'](entry.target);
      setOrdering(near.size > 0);
    }, { rootMargin: '0px 0px -12% 0px' });
    footerWatch.observe(footer);
    for (const block of [order, footer, document.querySelector('.visit'), window.matchMedia('(max-aspect-ratio: 1/1)').matches && document.querySelector('.board')]) if (block) orderWatch.observe(block);
    return () => {
      footerWatch.disconnect();
      orderWatch.disconnect();
    };
  }, [live]);

  return (
    <>
      <a className="skip" href="#pedido">Pular para o pedido</a>
      {live && (
        <div className="stage" data-ready={ready || undefined}>
          <picture>
            <source media="(max-aspect-ratio: 1/1)" srcSet="/stills/mesa-alta.webp" />
            <img src="/stills/mesa.webp" alt="" fetchPriority="high" />
          </picture>
          <SceneBoundary onFail={() => setLive(false)}>
            <Suspense fallback={null}>
              <Stage paused={covered} onReady={() => setReady(true)} />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
      <header className="top">
        <a className="brand" href="#abertura" aria-label="Brasa Mansa, início">
          <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6c3 9 14 13 14 25a14 14 0 0 1-28 0c0-6 3-9 6-13 1 4 3 5 5 5 0-6 0-11 3-17Z" /><path d="M4 58c4-9 15-14 28-14s24 5 28 14Z" /></svg>
          Brasa Mansa
        </a>
        <nav aria-label="Principal">
          <a href="#torra">A torra</a>
          <a href="#cardapio">Cardápio</a>
          <a href="#casa">Onde fica</a>
        </nav>
      </header>
      <a className="order-tab" href="#pedido" data-away={ordering || undefined} tabIndex={ordering ? -1 : undefined}>Montar pedido</a>
      <main>
        <Hero live={live} />
        <Roast live={live} />
        <Grind live={live} />
        <Pour live={live} />
        <Menu live={live} />
        <House live={live} />
        <Order live={live} />
      </main>
      <Footer />
    </>
  );
};
