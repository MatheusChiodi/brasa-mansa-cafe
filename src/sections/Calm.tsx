import { counter, money } from '../content';
import { useChapter } from '../lib/useChapter';
import { Still, type SectionProps } from './Story';

export const Menu = ({ live }: SectionProps) => {
  const ref = useChapter<HTMLElement>('cardapio', live);
  return (
    <section id="cardapio" ref={ref} className="chapter menu" aria-labelledby="cardapio-titulo">
      <div className="board">
        <h2 id="cardapio-titulo">No balcão</h2>
        <ul>
          {counter.map((item) => (
            <li key={item.id}>
              <span className="name">{item.name}</span>
              <span className="price">{money(item.price)}</span>
              <span className="detail">{item.detail}</span>
            </li>
          ))}
        </ul>
        <p className="note">Preços de exemplo. Leite de aveia sem custo a mais.</p>
      </div>
      <Still live={live} name="balcao" alt="Xícara de espresso e pães de queijo num prato de cerâmica, vistos de cima" />
    </section>
  );
};

const hours = [
  ['Terça a sexta', '7h às 19h'],
  ['Sábado', '8h às 17h'],
  ['Domingo e segunda', 'Fechado'],
];

export const House = ({ live }: SectionProps) => {
  const ref = useChapter<HTMLElement>('casa', live);
  return (
    <section id="casa" ref={ref} className="chapter house" aria-labelledby="casa-titulo">
      <div className="house-copy">
        <h2 id="casa-titulo">Uma torradeira e uma janela para o nascente</h2>
        <div className="house-text">
          <p>A casa cabe em duas frases. No fundo fica a torradeira, que faz cinco quilos por vez. Na frente fica uma mesa comprida de madeira, e o sol bate nela até as dez.</p>
          <p>Torramos às terças e sextas, de manhã. Quem chega cedo ouve o estalo do grão e pode levar café daquele dia. Ele fica melhor depois de quatro dias de descanso, e a data vai escrita no pacote.</p>
        </div>
      </div>
      <Still live={live} name="casa" alt="Mesa comprida de madeira com saca de juta, xícara, pães de queijo e pacote de café" />
      <div className="visit">
        <address>
          Rua do Bule Azul, 0<br />
          Vila do Vapor
          <small>Endereço inventado, como a cafeteria.</small>
        </address>
        <table>
          <caption>Horários</caption>
          <tbody>
            {hours.map(([day, time]) => (
              <tr key={day}><th scope="row">{day}</th><td>{time}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export const Footer = () => (
  <footer>
    <p className="big" aria-hidden="true">Brasa Mansa</p>
    <div>
      <p>Marca fictícia. Site criado por <a href="https://www.mchiodi.com">Matheus Chiodi</a>.</p>
      <a className="want" href="https://www.mchiodi.com/?contato=brasa-mansa-cafe">Quero um site assim</a>
    </div>
  </footer>
);
