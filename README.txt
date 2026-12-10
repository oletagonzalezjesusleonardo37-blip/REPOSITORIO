PORTAFOLIO DE EVIDENCIAS – Estructura de Datos
Universidad Tecnológica de Escuinapa (UTESC)

CONTENIDO
- 125 programas en Java y 55 en JavaScript (tus programas reales).
- Organizados por apartado: Básicos, Selectividad, Ciclos For, While, Do While, Arreglos y Listas (solo se muestran los que tienen programas).
- Cada tarjeta tiene: Ver detalles · ▶ Ejecutar · Descargar.

CÓMO SE EJECUTAN
- JavaScript: «▶ Ejecutar» abre el programa directo en una pestaña nueva (archivos js-*.html).
- Java: «▶ Ejecutar» abre una segunda ventana (ejecutar.html) con el código a la izquierda
  y una consola a la derecha. Cuando el programa pide datos (Scanner o prompt), escribes
  en la propia consola y pulsas Enter.
- Java: se ejecuta con javalite.js, un intérprete de Java incluido en el portafolio.
  No hay que compilar ni instalar nada. Soporta lo que usan los programas del curso:
  Scanner, System.out (print/println/printf), variables, operadores, if/else, switch,
  while, do-while, for, arreglos, Math y métodos estáticos propios.
  No soporta clases propias con objetos, ArrayList ni listas enlazadas.

PUBLICAR EN GITHUB PAGES
1. Sube TODO el contenido de esta carpeta a la raíz del repositorio (reemplaza lo anterior).
2. Settings → Pages → Deploy from a branch → main / (root).

ESTRUCTURA
Todos los archivos van sueltos en la raíz (sin carpetas). Los programas de JavaScript son los js-*.html:
app.js        (lógica del portafolio)
javalite.js   (intérprete de Java)
proyectos.json (lista de programas: títulos y descripciones; puedes editarlos)
datos.js      (copia de respaldo para abrir el portafolio sin servidor)
datos.js  (aquí va el código de los 125 programas; no hace falta subir la carpeta evidencias)

CAMBIAR TÍTULOS O AGREGAR PROGRAMAS
1. Agrega el código del programa en datos.js (dentro de FUENTES).
2. Agrega o edita su entrada en proyectos.json (id, title, description, category, file, language).
   Categorías: basicos, selectividad, for, while, dowhile, arreglos, listas.
