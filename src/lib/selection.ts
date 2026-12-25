import type { CoffeeId } from '../content';

/** Bridge from the order form to the 3D bag, kept apart so the page never pulls in three.js. */
export const selection: { coffee: CoffeeId } = { coffee: 'mansa' };
export const setCoffee = (coffee: CoffeeId) => {
  selection.coffee = coffee;
};
