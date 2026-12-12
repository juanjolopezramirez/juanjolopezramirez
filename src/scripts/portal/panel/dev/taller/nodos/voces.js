/* LAS PALABRAS DE DIOS, DE JESUS Y DEL ESPIRITU SANTO, MARCADAS A MANO: tres marcas del editor sobre cualquier trozo de texto
   (contenido/taller/voces.js dice cuales). Pedido asi: «Yo las marco a mano». Se ponen y se quitan con la burbuja (Burbuja.js) o con
   Alt+Mayús+D, J o E; Ctrl+Z las deshace como cualquier otra.

   - En la mesa y en el PDF son un <span class="dios | jesus | espiritu">, del color que se lee sobre el papel de su capitulo (colores.js →
     tonosDe; las reglas viven en hoja.js). Van por dentro de las demas marcas: un color puesto a mano encima no las tapa.
   - Un trozo lo dice uno solo: poner una quita la otra (`excludes`).
   - No son «contagiosas» (`inclusive: false`): lo que se escribe justo despues ya no sale en color.
   - «Copiar estilo» no las copia ni las borra (estiloCopiado.js → MARCAS_DE_ESTILO): el color dice quien habla, no es adorno.
   - Lo que se guarda pasa por marcas.js (limpiarMarcas): solo { type }, sin atributos. */
import { Mark } from '@tiptap/core';
import { MARCAS_DE_VOZ, VOCES_A_MANO } from '../../../../../contenido/taller/voces.js';

/* Pone o quita una voz en lo elegido, en un solo paso de Ctrl+Z. Las otras se quitan antes: el editor no deja poner una marca sobre
   otra que la excluye. Da false si ahi no se puede. */
export function alternarVoz(ed, marca) {
  const { $from, $to } = ed.state.selection, tipo = ed.schema.marks[marca];
  if (!ed.isEditable || ![$from, $to].some((x) => x.parent.inlineContent && x.parent.type.allowsMarkType(tipo))) return false;
  const cadena = ed.chain();
  for (const k of MARCAS_DE_VOZ) if (k !== marca) cadena.unsetMark(k);
  return cadena.toggleMark(marca).run();
}

export const MarcasDeVoz = VOCES_A_MANO.map(({ marca, letra }) => Mark.create({
  name: marca,
  group: 'voz',
  excludes: 'voz',
  inclusive: false,
  /* Despues de las demas: queda por dentro (la marca de rango mayor va por fuera) */
  priority: 90,
  parseHTML() { return [{ tag: `span.${marca}` }]; },
  renderHTML() { return ['span', { class: marca }, 0]; },
  addKeyboardShortcuts() {
    return { [`Alt-Shift-${letra}`]: () => alternarVoz(this.editor, marca) };
  }
}));
