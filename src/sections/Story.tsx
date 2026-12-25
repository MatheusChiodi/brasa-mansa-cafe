import { useRef } from 'react';
import { roastSteps } from '../content';
import { useChapter } from '../lib/useChapter';

export interface SectionProps {
  live: boolean;
}

export const Still = ({ name, alt, live }: { name: string; alt: string; live: boolean }) =>
  live ? null : <img className="still" src={`/stills/${name}.webp`} alt={alt} width={1600} height={1000} loading={name === 'graos' ? undefined : 'lazy'} />;

export const Hero = ({ live }: SectionProps) => {
  const ref = useChapter<HTMLElement>('abertura', live);
  return (
    <section id="abertura" ref={ref} className="chapter hero" aria-labelledby="titulo">
      <div className="pin">
        <Still live={live} name="graos" alt="Um punhado de grãos de café crus sobre uma mesa de madeira, com sol de janela" />
        <div className="hero-copy">
          <h1 id="titulo">Torra sem pressa.</h1>
          <p>A Brasa Mansa torra o próprio café, em fogo baixo e em pouca quantidade. Você toma no balcão ou leva o pacote da semana.</p>
        </div>
      </div>
    </section>
  );
};

/** The roast itself ends before the pinned stretch does. */
const ROAST_SPAN = 0.76;

const temperature = (p: number) => {
  let i = 0;
  while (i < roastSteps.length - 2 && p > roastSteps[i + 1].at) i++;
  const [a, b] = [roastSteps[i], roastSteps[i + 1]];
  const t = Math.min(1, Math.max(0, (p - a.at) / (b.at - a.at)));
  return Math.round(a.temp + (b.temp - a.temp) * t);
};

export const Roast = ({ live }: SectionProps) => {
  const dial = useRef<HTMLSpanElement>(null);
  const ref = useChapter<HTMLElement>('torra', live, (p) => {
    if (dial.current) dial.current.textContent = String(temperature(p / ROAST_SPAN));
  });
  return (
    <section id="torra" ref={ref} className="chapter roast" aria-labelledby="torra-titulo">
      <div className="pin">
        <Still live={live} name="torra" alt="Os mesmos grãos já torrados, marrons e com brilho de óleo" />
        <div className="roast-copy">
          <h2 id="torra-titulo">Do verde ao Tição</h2>
          <p className="dial" aria-hidden="true"><span ref={dial}>25</span> °C</p>
          <ol className="steps">
            {roastSteps.map((step, i) => (
              <li key={step.title} data-from={i === 0 ? 0 : step.at * ROAST_SPAN} data-to={roastSteps[i + 1] ? roastSteps[i + 1].at * ROAST_SPAN : 2}>
                <h3>{step.title} <span className="step-temp">{step.temp} °C</span></h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};

export const Grind = ({ live }: SectionProps) => {
  const ref = useChapter<HTMLElement>('moagem', live);
  return (
    <section id="moagem" ref={ref} className="chapter grind" aria-labelledby="moagem-titulo">
      <div className="pin">
        <Still live={live} name="moagem" alt="Um monte de café moído sobre a madeira" />
        <div className="grind-copy">
          <h2 id="moagem-titulo" className="paint" data-from="0.02">Moído só na hora de passar</h2>
          <p className="paint" data-from="0.1">Pó parado perde o cheiro em minutos. O moinho fica ao lado do caixa, e a gente acerta a moagem pelo jeito que você faz café em casa.</p>
        </div>
      </div>
    </section>
  );
};

export const Pour = ({ live }: SectionProps) => {
  const ref = useChapter<HTMLElement>('xicara', live);
  return (
    <section id="xicara" ref={ref} className="chapter pour" aria-labelledby="xicara-titulo">
      <div className="pin">
        <Still live={live} name="xicara" alt="Xícara de cerâmica cheia de espresso com crema dourada" />
        <div className="pour-copy">
          <h2 id="xicara-titulo" className="paint" data-from="0">Vinte e oito segundos</h2>
          <p className="paint" data-from="0.04" data-to="0.5">São dezoito gramas de pó para trinta e seis de café. Se correr mais rápido fica aguado, se demorar amarga.</p>
          <p className="paint" data-from="0.5">Quando a crema fecha a xícara inteira, está pronto. Beba logo, que ela dura dois minutos.</p>
        </div>
      </div>
    </section>
  );
};
