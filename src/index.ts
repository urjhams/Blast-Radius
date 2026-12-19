import { createHandler } from './resolver/calls';
import { products } from './resolver/products';

export const handler = createHandler(products);
