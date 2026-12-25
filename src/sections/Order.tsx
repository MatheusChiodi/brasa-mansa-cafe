import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { coffees, counter, grinds, money, pickupTimes, sizes, type CoffeeId } from '../content';
import { useChapter } from '../lib/useChapter';
import { setCoffee } from '../lib/selection';
import type { SectionProps } from './Story';

interface Line {
  key: string;
  name: string;
  detail: string;
  price: number;
  quantity: number;
}

const MAX = 12;

const Stepper = ({ value, label, onChange, min = 1 }: { value: number; label: string; onChange: (value: number) => void; min?: number }) => (
  <div className="stepper" role="group" aria-label={`Quantidade: ${label}`}>
    <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Menos ${label}`}>−</button>
    <output aria-live="polite">{value}</output>
    <button type="button" onClick={() => onChange(value + 1)} disabled={value >= MAX} aria-label={`Mais ${label}`}>+</button>
  </div>
);

export const Order = ({ live }: SectionProps) => {
  const ref = useChapter<HTMLElement>('pedido', live);
  const [coffeeId, setCoffeeId] = useState<CoffeeId>('mansa');
  const [sizeId, setSizeId] = useState<string>('250');
  const [grind, setGrind] = useState<string>(grinds[0]);
  const [quantity, setQuantity] = useState(1);
  const [extra, setExtra] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [name, setName] = useState('');
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState<{ lines?: string; name?: string; time?: string }>({});
  const [done, setDone] = useState(false);
  const [status, setStatus] = useState('');
  const doneRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLSelectElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);

  const coffee = coffees.find((c) => c.id === coffeeId) ?? coffees[0];
  const size = sizes.find((s) => s.id === sizeId) ?? sizes[0];
  const price = Math.round(coffee.price * size.factor);
  const total = useMemo(() => lines.reduce((sum, line) => sum + line.price * line.quantity, 0), [lines]);

  useEffect(() => setCoffee(coffeeId), [coffeeId]);
  useEffect(() => {
    // The ticket changes the page height; the 3D journey is measured from it.
    ScrollTrigger.refresh();
    if (done) doneRef.current?.focus();
  }, [lines.length, done]);

  const add = (line: Omit<Line, 'quantity'>, count: number) => {
    setLines((current) => {
      const found = current.find((l) => l.key === line.key);
      return found
        ? current.map((l) => (l === found ? { ...l, quantity: Math.min(MAX, l.quantity + count) } : l))
        : [...current, { ...line, quantity: count }];
    });
    setErrors((e) => ({ ...e, lines: undefined }));
    setStatus(`${line.name} entrou no pedido.`);
  };

  const addCoffee = () => {
    add({ key: `${coffeeId}-${sizeId}-${grind}`, name: `${coffee.name}, ${size.label}`, detail: grind, price }, quantity);
    setQuantity(1);
  };

  const addExtra = () => {
    const item = counter.find((c) => c.id === extra);
    if (!item) return;
    add({ key: item.id, name: item.name, detail: 'Do balcão', price: item.price }, 1);
    setExtra('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      lines: lines.length ? undefined : 'O pedido está vazio. Escolha um café e toque em “Pôr no pedido”.',
      name: name.trim().length >= 2 ? undefined : 'Escreva o nome que vamos chamar no balcão.',
      time: time ? undefined : 'Escolha a que horas você passa.',
    };
    setErrors(next);
    if (next.lines) addRef.current?.focus();
    else if (next.name) nameRef.current?.focus();
    else if (next.time) timeRef.current?.focus();
    else setDone(true);
  };

  const restart = () => {
    setLines([]);
    setTime('');
    setDone(false);
    setStatus('Pedido novo, em branco.');
  };

  return (
    <section id="pedido" ref={ref} className="chapter order" aria-labelledby="pedido-titulo">
      <div className="paper">
        <h2 id="pedido-titulo">Monte o pedido e passe para buscar</h2>
        <p className="visually-hidden" role="status">{status}</p>

        {done ? (
          <div className="done">
            <h3 ref={doneRef} tabIndex={-1}>Fechado, {name.trim()}.</h3>
            <p>Retirada das {time}, no balcão da Rua do Bule Azul.</p>
            <ul className="receipt">
              {lines.map((line) => (
                <li key={line.key}><span>{line.quantity} × {line.name}<small>{line.detail}</small></span><span>{money(line.price * line.quantity)}</span></li>
              ))}
              <li className="sum"><span>Total</span><span>{money(total)}</span></li>
            </ul>
            <p className="demo">Isto é uma demonstração: a Brasa Mansa não existe e nada foi enviado nem cobrado.</p>
            <button type="button" className="main" onClick={restart}>Fazer outro pedido</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <div className="build">
              <fieldset className="bags">
                <legend>Café</legend>
                {coffees.map((c) => (
                  <label key={c.id} style={{ '--paper': c.paper } as React.CSSProperties} data-id={c.id}>
                    <input type="radio" name="cafe" value={c.id} checked={c.id === coffeeId} onChange={() => setCoffeeId(c.id)} />
                    <strong>{c.name}</strong>
                    <span>{c.roast}</span>
                    <span>{c.notes}</span>
                  </label>
                ))}
              </fieldset>
              <fieldset className="sizes">
                <legend>Tamanho</legend>
                {sizes.map((s) => (
                  <label key={s.id}>
                    <input type="radio" name="tamanho" value={s.id} checked={s.id === sizeId} onChange={() => setSizeId(s.id)} />
                    <strong>{s.label}</strong>
                    <span>{money(Math.round(coffee.price * s.factor))}</span>
                  </label>
                ))}
              </fieldset>
              <div className="field">
                <label htmlFor="moagem-campo">Moagem</label>
                <select id="moagem-campo" value={grind} onChange={(e) => setGrind(e.target.value)}>
                  {grinds.map((g) => <option key={g}>{g}</option>)}
                </select>
              </div>
              <div className="add">
                <Stepper value={quantity} label={`pacotes de ${coffee.name}`} onChange={setQuantity} />
                <button type="button" className="main" ref={addRef} onClick={addCoffee}>Pôr no pedido, {money(price * quantity)}</button>
              </div>
              <div className="field extra">
                <label htmlFor="balcao-campo">Algo do balcão para acompanhar</label>
                <div>
                  <select id="balcao-campo" value={extra} onChange={(e) => setExtra(e.target.value)}>
                    <option value="">Escolha se quiser</option>
                    {counter.map((c) => <option key={c.id} value={c.id}>{c.name}, {money(c.price)}</option>)}
                  </select>
                  <button type="button" onClick={addExtra} disabled={!extra}>Pôr</button>
                </div>
              </div>
            </div>

            <div className="ticket">
              <h3>Seu pedido</h3>
              {lines.length === 0 ? (
                <p className="empty" data-error={errors.lines ? '' : undefined} role={errors.lines ? 'alert' : undefined}>{errors.lines ?? 'Ainda vazio. O que você puser aparece aqui, com o total.'}</p>
              ) : (
                <ul>
                  {lines.map((line) => (
                    <li key={line.key}>
                      <span className="what">{line.name}<small>{line.detail}</small></span>
                      <Stepper value={line.quantity} label={line.name} min={0} onChange={(value) => {
                        setLines((current) => (value === 0 ? current.filter((l) => l.key !== line.key) : current.map((l) => (l.key === line.key ? { ...l, quantity: value } : l))));
                        if (value === 0) setStatus(`${line.name} saiu do pedido.`);
                      }} />
                      <span className="cost">{money(line.price * line.quantity)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="total"><span>Total</span> <output>{money(total)}</output></p>
              <div className="field">
                <label htmlFor="nome">Seu nome</label>
                <input id="nome" ref={nameRef} value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'nome-erro' : undefined} />
                {errors.name && <p className="error" id="nome-erro">{errors.name}</p>}
              </div>
              <div className="field">
                <label htmlFor="hora">Passo para buscar</label>
                <select id="hora" ref={timeRef} value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={Boolean(errors.time)} aria-describedby={errors.time ? 'hora-erro' : undefined}>
                  <option value="">Escolha um horário</option>
                  {pickupTimes.map((t) => <option key={t}>{t}</option>)}
                </select>
                {errors.time && <p className="error" id="hora-erro">{errors.time}</p>}
              </div>
              <button type="submit" className="main">Confirmar retirada</button>
              <p className="demo">Demonstração: nada é enviado nem cobrado.</p>
            </div>
          </form>
        )}
      </div>
    </section>
  );
};
