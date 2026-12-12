/* LOS TRAZOS DE LAS TRES PERSONAS, en la caja de 24: la zarza que arde y no se consume (Éxodo 3), la cruz, y la paloma que baja
   (Mateo 3:16). Los usan el filtro del lector (components/Voz.astro) y la burbuja del Taller (panel/dev/taller/Burbuja.js). */
export const TRAZOS_VOZ = Object.freeze({
  d: {
    llama: 'M5.2 18.8C2.4 16.3 2.2 12.3 4.7 9.3c.3 1.2.9 1.9 1.8 2.2C6.7 8 8.6 4.7 12 2.3c-.2 2.7.8 4.1 2.1 5.6.8.9 1.3 1.8 1.4 2.9.9-.5 1.4-1.3 1.5-2.5 3.7 3.3 4.3 7.5 1.8 10.5',
    ramas: ['M12 21.6v-7.3', 'M12 19.8c-2-.1-4.3-1.2-5.5-3.4', 'M12 19.8c2-.1 4.3-1.2 5.5-3.4', 'M12 16.8l-2.2-2.2', 'M12 16.8l2.2-2.2']
  },
  j: { palo: 'M12 3.5v17', travesano: 'M6.8 8.9h10.4' },
  e: {
    cuerpo: 'M2.8 12.9l2.6-1.1c.4-1.4 1.6-2.2 3-2.1 2.7.2 3.9 2.6 6.6 3.1l6.2-.6-3.3 3.2c-1.6 2.7-4.3 3.9-7.2 3.6-3.2-.3-5.3-2.9-5.3-7.2',
    ala: 'M9.6 10.1C9.4 6.9 11 4 14 2.6c.4 1.3.5 2.5.3 3.6 1.3-.6 2.7-.8 4.1-.5-.4 3.2-1.8 5.6-4.2 6.9'
  }
});
