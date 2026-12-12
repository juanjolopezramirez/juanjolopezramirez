/* QUIEN HABLA, MARCADO A MANO en el texto de un libro: Dios, Jesus y el Espiritu Santo, cada uno con su marca del editor
   (panel/dev/taller/nodos/voces.js), su letra en las notas del PDF (la misma del filtro del lector) y su color.

     marca     el nombre de la marca, la clase del texto y la clave del color en ConfigPagina
     letra     d, j, e (biblia/vozEnCita.js)
     variable  donde va su color en una hoja
     tonos     el de siempre: [sobre papel claro, sobre papel oscuro]
     muestras  atajos al elegir otro (cualquier color vale)

   Un trozo lo dice uno solo: las tres marcas se excluyen. Puro. */
export const VOCES_A_MANO = Object.freeze([
  { marca: 'dios', letra: 'd', variable: '--hoja-dios', tonos: ['#9a4b00', '#ffb257'], muestras: ['#9a4b00', '#b35a00', '#8a5a00', '#7a4a12', '#a33d0f', '#6b4a1f', '#5a3d8a'] },
  { marca: 'jesus', letra: 'j', variable: '--hoja-rojo', tonos: ['#a82a1e', '#ff9c8f'], muestras: ['#c0392b', '#b3261e', '#9b1c1c', '#d64541', '#8b1e3f', '#7a1f2b', '#6d1a36'] },
  { marca: 'espiritu', letra: 'e', variable: '--hoja-espiritu', tonos: ['#1d5fa8', '#8fc4ff'], muestras: ['#1d5fa8', '#2a6f97', '#1f4e79', '#0f6b6b', '#3b5bb5', '#24496e', '#4a5a8a'] }
].map((v) => Object.freeze({ ...v, tonos: Object.freeze(v.tonos), muestras: Object.freeze(v.muestras) })));
export const MARCAS_DE_VOZ = Object.freeze(VOCES_A_MANO.map((v) => v.marca));
export const esMarcaDeVoz = (t) => MARCAS_DE_VOZ.includes(t);
