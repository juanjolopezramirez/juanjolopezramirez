/* LOS TRAZOS DE LAS TRES PERSONAS, en la caja de 24: la zarza que arde y no se consume (Éxodo 3), la cruz, y la paloma que baja
   (Mateo 3:16). La paloma va llena y en tres piezas (ala de atrás, cuerpo y ala de adelante) para que aletee: es la de Twemoji
   (CC BY 4.0, THIRD-PARTY.md), sin la rama. Los usan el filtro del lector (components/Voz.astro) y la burbuja del Taller
   (panel/dev/taller/Burbuja.js). */
export const TRAZOS_VOZ = Object.freeze({
  d: {
    llama: 'M5.2 18.8C2.4 16.3 2.2 12.3 4.7 9.3c.3 1.2.9 1.9 1.8 2.2C6.7 8 8.6 4.7 12 2.3c-.2 2.7.8 4.1 2.1 5.6.8.9 1.3 1.8 1.4 2.9.9-.5 1.4-1.3 1.5-2.5 3.7 3.3 4.3 7.5 1.8 10.5',
    ramas: ['M12 21.6v-7.3', 'M12 19.8c-2-.1-4.3-1.2-5.5-3.4', 'M12 19.8c2-.1 4.3-1.2 5.5-3.4', 'M12 16.8l-2.2-2.2', 'M12 16.8l2.2-2.2']
  },
  j: { palo: 'M12 3.5v17', travesano: 'M6.8 8.9h10.4' },
  e: {
    lejos: 'M6.43 1.33c.67.67 2 4.67 2 6.67s-1.33 4 1.33 5.33s3.33-.67 3.33-3.33S12.43 4.67 11.77 3.33s-1.33 0-1.33 0s-.67-2.67-1.33-2.67s-.67 1.33-.67 1.33s-1.33-1.33-2-1.33s0 .67 0 .67z',
    cuerpo: 'M5.77 10c2 0 2.67 2.67 4 2.67c2 .4 3.33 2.27 5.33 3.33c0 0 2.03 1.12 2.67 1.33c2 .67 4.67.67 4.67.67s0 .67-1.33 1.33c0 0 .67.67 0 1.33s-1.33.67-1.33.67s.67 1.33-1.33.67s-4-2.67-4-2.67s-3.33.67-6-.67s-4-4-4-5.33s-2-.67-2.67-.67s1.33-1.33 2-1.33c0 0 0-1.33 2-1.33z',
    cerca: 'M9.77 12.67C11.1 12.67 10.43 10.67 11.77 10.67s6.67-3.33 6.67-7.33s2-2 2-.67c.67 0 1.33 1.06 1.33 2c0 .67 0 1.33-.67 2c.67 0 1.33 1.33.67 2c.67 2-.67 4-2 4.67c0 .67-1.33 2-2.67 1.33c0 0-.67 2-2 1.33C13.1 17.33 9.77 16 9.77 12.67z'
  }
});
