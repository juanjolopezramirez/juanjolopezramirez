/* LAS PALABRAS DE JESUS, MARCADAS A MANO: una marca del editor sobre cualquier trozo de texto. Él lo pidio asi: «Yo las marco a mano».
   Se pone y se quita con el boton de la burbuja (Burbuja.js) o con Alt+Mayús+J; Ctrl+Z la deshace como cualquier otra.

   - En la mesa y en el PDF es un <span class="jesus">, del rojo que se lee sobre el papel de su capitulo (--hoja-rojo, colores.js → tonosDe;
     la regla vive en hoja.js). Va por dentro de las demas marcas: un color puesto a mano encima no tapa el rojo.
   - No es «contagiosa» (`inclusive: false`): lo que se escribe justo despues ya no sale en rojo.
   - «Copiar estilo» no la copia ni la borra (estiloCopiado.js → MARCAS_DE_ESTILO): el rojo dice quien habla, no es adorno.
   - Lo que se guarda pasa por marcas.js (limpiarMarcas): solo { type: 'jesus' }, sin atributos. */
import { Mark } from '@tiptap/core';

export const Jesus = Mark.create({
  name: 'jesus',
  inclusive: false,
  /* Despues de las demas: queda por dentro (la marca de rango mayor va por fuera) */
  priority: 90,
  parseHTML() { return [{ tag: 'span.jesus' }]; },
  renderHTML() { return ['span', { class: 'jesus' }, 0]; },
  addCommands() {
    return { alternarJesus: () => ({ commands }) => commands.toggleMark(this.name) };
  },
  addKeyboardShortcuts() {
    return { 'Alt-Shift-j': () => this.editor.isEditable && this.editor.commands.alternarJesus() };
  }
});
