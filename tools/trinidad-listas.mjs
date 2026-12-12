/* LO QUE LA LISTA DE GLYSSEN NO DECIDE, decidido a mano (tools/biblia-trinidad.mjs las suma y las quita). Cada entrada:
   [libro (USFM), capitulo, 'versiculos', motivo]. El autor del sitio las revisa antes de publicarlas. Todas las referencias, en la
   numeracion de las Biblias de hoy (la de biblia/versos.js). */

/* Palabras de Dios que Glyssen marca como «posibles», o que pone en boca de «la Escritura» */
export const DIOS_SUMAR = Object.freeze([
  ['PSA', 75, '2-3', 'Dios responde: «Cuando yo tuviere tiempo, yo juzgaré rectamente»'],
  ['PSA', 81, '6-16', 'Dios habla a su pueblo: «Oye, pueblo mío»'],
  ['PSA', 82, '2-7', 'Dios juzga en medio de los jueces: «Yo dije: Vosotros sois dioses»'],
  ['PSA', 91, '14-16', 'Dios responde: «Por cuanto en mí ha puesto su voluntad»'],
  ['REV', 1, '8', '«Yo soy el Alpha y la Omega… dice el Señor»; también sale en Jesús']
]);

/* Un apostol (o Esteban, o un evangelista) repite palabras que Dios dijo. Solo donde el texto lo dice, o donde Dios habla en primera
   persona en el pasaje del Antiguo Testamento que se cita. */
export const DIOS_CITADO = Object.freeze([
  ['MAT', 2, '15', 'Oseas 11:1'], ['MAT', 12, '18-21', 'Isaías 42:1-4'],
  ['ACT', 2, '17-21', 'Joel 2:28-32, «dice Dios»'], ['ACT', 7, '3', 'Génesis 12:1, en el discurso de Esteban'], ['ACT', 7, '6-7', 'Génesis 15:13-14'], ['ACT', 7, '32-34', 'Éxodo 3:5-10, la zarza'], ['ACT', 7, '42-43', 'Amós 5:25-27'], ['ACT', 7, '49-50', 'Isaías 66:1-2'],
  ['ACT', 13, '22', '1 Samuel 13:14'], ['ACT', 13, '33-34', 'Salmo 2:7, Isaías 55:3'], ['ACT', 13, '47', 'Isaías 49:6'], ['ACT', 15, '16-18', 'Amós 9:11-12'],
  ['ROM', 4, '17-18', 'Génesis 17:5 y 15:5'], ['ROM', 9, '7', 'Génesis 21:12'], ['ROM', 9, '9', 'Génesis 18:10'], ['ROM', 9, '12-13', 'Génesis 25:23, Malaquías 1:2-3'], ['ROM', 9, '15', 'Éxodo 33:19'], ['ROM', 9, '17', 'Éxodo 9:16'], ['ROM', 9, '25-26', 'Oseas 2:23 y 1:10'], ['ROM', 9, '33', 'Isaías 28:16'],
  ['ROM', 10, '19-21', 'Deuteronomio 32:21, Isaías 65:1-2'], ['ROM', 11, '4', '1 Reyes 19:18'], ['ROM', 11, '27', 'Isaías 59:21'], ['ROM', 12, '19', 'Deuteronomio 32:35'], ['ROM', 14, '11', 'Isaías 45:23'],
  ['1CO', 1, '19', 'Isaías 29:14'], ['1CO', 14, '21', 'Isaías 28:11-12'], ['2CO', 4, '6', 'Génesis 1:3'], ['2CO', 6, '2', 'Isaías 49:8'], ['2CO', 6, '16-18', 'Levítico 26:12, Isaías 52:11'], ['GAL', 3, '8', 'Génesis 12:3'],
  ['HEB', 1, '5-13', 'lo que Dios dice a su Hijo y de sus ángeles'], ['HEB', 4, '3-5', 'Salmo 95:11'], ['HEB', 5, '5-6', 'Salmos 2:7 y 110:4'], ['HEB', 6, '14', 'Génesis 22:17'], ['HEB', 7, '21', 'Salmo 110:4'], ['HEB', 8, '5', 'Éxodo 25:40'], ['HEB', 8, '8-12', 'Jeremías 31:31-34'],
  ['HEB', 10, '30', 'Deuteronomio 32:35-36'], ['HEB', 10, '37-38', 'Habacuc 2:3-4'], ['HEB', 11, '18', 'Génesis 21:12'], ['HEB', 12, '26', 'Hageo 2:6'], ['HEB', 13, '5', 'Deuteronomio 31:6'],
  ['JAS', 2, '11', 'Éxodo 20:13-14'], ['1PE', 1, '16', 'Levítico 11:44'], ['1PE', 2, '6', 'Isaías 28:16']
]);

/* Glyssen las da a Dios, pero el texto las pone en boca de otro */
export const DIOS_QUITAR = Object.freeze([['ROM', 10, '6-7', 'habla «la justicia que es por la fe», no Dios']]);

/* EL ESPIRITU SANTO: Glyssen no alcanza (marca a Ezequiel con dudas y no trae Hebreos 3 ni Apocalipsis 2-3), asi que la lista es entera a mano.
   Solo donde el texto de la Biblia dice que es el Espiritu quien habla, dice o clama. */
export const ESPIRITU_LISTA = Object.freeze([
  ['2SA', 23, '2-3', '«El Espíritu de Jehová ha hablado por mí»'],
  ['EZK', 3, '24-27', '«Entróme el Espíritu… y hablóme, y díjome»'],
  ['EZK', 11, '5-12', '«Y cayó sobre mí el Espíritu de Jehová, y díjome»'],
  ['ACT', 8, '29', '«Y el Espíritu dijo á Felipe»'],
  ['ACT', 10, '19-20', '«le dijo el Espíritu: He aquí, tres hombres te buscan»'],
  ['ACT', 13, '2', '«dijo el Espíritu Santo: Apartadme á Bernabé y á Saulo»'],
  ['ACT', 20, '23', '«el Espíritu Santo… me da testimonio, diciendo»'],
  ['ACT', 21, '11', '«Esto dice el Espíritu Santo»'],
  ['ACT', 28, '25-27', '«Bien ha hablado el Espíritu Santo por el profeta Isaías»'],
  ['GAL', 4, '6', '«el Espíritu de su Hijo en vuestros corazones, el cual clama: Abba, Padre»'],
  ['1TI', 4, '1', '«Empero el Espíritu dice manifiestamente»'],
  ['HEB', 3, '7-11', '«como dice el Espíritu Santo»'],
  ['HEB', 10, '15-17', '«Y atestíguanos lo mismo el Espíritu Santo»'],
  ['REV', 2, '7,11,17,29', '«oiga lo que el Espíritu dice á las iglesias»; también sale en Jesús'],
  ['REV', 3, '6,13,22', '«oiga lo que el Espíritu dice á las iglesias»; también sale en Jesús'],
  ['REV', 14, '13', '«Sí, dice el Espíritu, que descansarán de sus trabajos»'],
  ['REV', 22, '17', '«Y el Espíritu y la Esposa dicen: Ven»']
]);
