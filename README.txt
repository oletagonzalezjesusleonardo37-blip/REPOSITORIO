PORTAFOLIO DE EVIDENCIAS – Estructura de Datos
Universidad Tecnológica de Escuinapa (UTESC)

CONTENIDO
- 125 programas en Java (tus programas reales). Se quitaron los ejemplos de JavaScript.
- Organizados por apartado: Prácticas, Estructuras de datos, 2.º parcial, Ciclos while, Do while, Arreglos y Chamba de la tarde (en orden por número).
- Cada tarjeta tiene: Ver detalles · ▶ Ejecutar · Descargar.

CÓMO SE EJECUTAN
- Botón «▶ Ejecutar»: abre una segunda ventana (ejecutar.html) con el código a la izquierda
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
Todos los archivos van sueltos en la raíz (sin carpetas):
app.js        (lógica del portafolio)
javalite.js   (intérprete de Java)
proyectos.json (lista de programas: títulos y descripciones; puedes editarlos)
datos.js      (copia de respaldo para abrir el portafolio sin servidor)
datos.js  (aquí va el código de los 125 programas; no hace falta subir la carpeta evidencias)

CAMBIAR TÍTULOS O AGREGAR PROGRAMAS
1. Agrega el código del programa en datos.js (dentro de FUENTES).
2. Agrega o edita su entrada en proyectos.json (id, title, description, category, file, language).
   Categorías: practicas, estructuras, parcial2, while, dowhile, arreglos, chamba.
