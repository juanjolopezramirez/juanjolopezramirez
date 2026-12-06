/* El parrafo. `capital` es la letra grande del comienzo. */
import { alineacion, el, estiloBloque, renglones } from './ayuda.js';
import { datosDeEspacio } from '../Renglones.js';

export const tipo = 'parrafo';
export const nodos = ['paragraph'];
export const contextos = ['texto'];
export const contiene = 'enlinea';
export const editor = 'starter-kit';

/* `interlinea`, `antes` y `despues` (Renglones.js) solo van cuando el autor los pidio: un parrafo de siempre no cambia ni una clave */
export const datos = (_, a) => ({ capital: a.capital === true, alinear: alineacion(a.alinear), ...datosDeEspacio(a) });
export const web = (n, hijos) => el('p', n.attrs.capital ? 'capital' : '', renglones(hijos), {}, estiloBloque(n.attrs));
export const pdf = web;
