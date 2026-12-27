/*
 * KOMA's words in English and Spanish. The language is the phone's, or on Android 13 and later the one set
 * there for KOMA alone: Spanish of any region gets Spanish, everything else English. A title's name, its authors and its groups stay as they are.
 *
 *   T('Left to right')                the phrase in the current language (English is the key)
 *   T('Chapter {n}', { n: 4 })        with its blanks filled in
 *   many(4, 'chapter')                a count and its noun: "4 chapters", "4 capítulos"
 *
 * Loaded by the page and by Node's tests (tests/i18n.test.js checks that every phrase has its Spanish).
 */
(function (root) {
  const ES = {
    // the tab bar and the pages
    'Catalog': 'Catálogo', 'My list': 'Mi lista', 'Settings': 'Ajustes', 'Pages': 'Páginas', 'Title': 'Título', 'Reader': 'Lector',

    // the catalog
    'All': 'Todo', 'American': 'Cómics', 'Manga': 'Manga', 'Manhwa': 'Manhwa', 'Manhua': 'Manhua', 'Comic': 'Cómic', 'Kind': 'Tipo',
    'Popular': 'Populares', 'Updated': 'Actualizados', 'Newest': 'Más nuevos', 'Highest rated': 'Mejor calificados', 'Recently added': 'Recién agregados',
    'By name': 'Por nombre', 'Best match': 'Más parecidos', 'Sort by': 'Ordenar por',
    'Everything': 'Todo', 'All ages': 'Todo público', '+18': '+18', 'To read here': 'Para leer aquí',
    '{n} new': '{n} nuevos', 'finished': 'terminado', 'page {n} of {all}': 'página {n} de {all}', 'page {n}': 'página {n}',
    'Search by title': 'Buscar por título', 'Filters': 'Filtros', 'Filters, {n} picked': 'Filtros, {n} elegidos', 'Continue': 'Continuar', 'Clear all': 'Quitar todos',
    'Any': 'Cualquiera', ' or ': ' o ', ' and ': ' y ', ' to ': ' a ', 'not {x}': 'sin {x}', 'Not {x}': 'Sin {x}', 'Remove {x}': 'Quitar {x}', 'Also {x}': 'También {x}',
    'Close to it': 'Parecidos', 'No exact match. Close to it': 'Ninguno igual. Parecidos',
    '+18 titles weren’t searched. Pick Everything to include them.': 'No se buscó en los títulos +18. Elige Todo para incluirlos.',
    '+18 titles weren’t searched. Turn them on in Settings.': 'No se buscó en los títulos +18. Actívalos en Ajustes.',
    'Found, but with no chapters to read here: {x}.': 'Existe, pero sin capítulos para leer aquí: {x}.', '{x} and {n} more': '{x} y {n} más',
    'Nothing to read for this one.': 'No hay nada para leer de este.', 'Nothing matches. Try fewer filters or another spelling.': 'Nada coincide. Prueba con menos filtros o escríbelo de otra forma.',
    'Try again': 'Intentar de nuevo', 'Add a key': 'Agregar clave', 'Change the key': 'Cambiar la clave', 'Comic Vine and Metron are searched by title only.': 'En Comic Vine y Metron solo se busca por título.',

    // the filters
    'Tags': 'Etiquetas', 'Made for': 'Público', 'Author': 'Autor', 'Country of origin': 'País de origen', 'Language': 'Idioma', 'Year': 'Año', 'Status': 'Estado',
    'In progress': 'En curso', 'Finished': 'Terminado', 'On hiatus': 'En pausa', 'Cancelled': 'Cancelado', 'Spanish': 'Español', 'Mexican Spanish': 'Español de México', 'English': 'Inglés',
    'Shounen (boys)': 'Shounen (chicos)', 'Shoujo (girls)': 'Shoujo (chicas)', 'Seinen (men)': 'Seinen (hombres)', 'Josei (women)': 'Josei (mujeres)',
    'Japan': 'Japón', 'South Korea': 'Corea del Sur', 'Korea': 'Corea', 'China, Hong Kong and Taiwan': 'China, Hong Kong y Taiwán', 'United States': 'Estados Unidos', 'Other, in English': 'Otro, en inglés',
    'Spain and Latin America': 'España y Latinoamérica', 'France': 'Francia', 'Brazil and Portugal': 'Brasil y Portugal', 'Indonesia': 'Indonesia', 'Thailand': 'Tailandia', 'Vietnam': 'Vietnam',
    'Year published': 'Año de publicación', 'Any year': 'Cualquier año', 'Search': 'Buscar', 'Type a year with four digits, such as 1998.': 'Escribe un año de cuatro cifras, como 1998.',
    'Writer or artist': 'Guionista o dibujante', 'Any author': 'Cualquier autor', 'No one by that name.': 'Nadie con ese nombre.',
    'Find a tag': 'Buscar una etiqueta', 'Has all of them': 'Tiene todas', 'Has any': 'Tiene alguna', 'Clear': 'Limpiar',
    'With {x}': 'Con {x}', ', without ': ', sin ', 'Without ': 'Sin ', 'Plus: it has to have it. Minus: leave it out.': 'Más: debe tenerla. Menos: déjala fuera.',
    'You often pick': 'Las que más eliges', 'Leave out {x}': 'Dejar fuera {x}', 'Include {x}': 'Incluir {x}', 'No tag by that name.': 'Ninguna etiqueta con ese nombre.',
    'Genre': 'Género', 'Theme': 'Tema', 'Format': 'Formato', 'Content': 'Contenido',

    // the tags, MangaDex's and the Archive's
    'Gore': 'Gore', 'Sexual Violence': 'Violencia sexual', '4-Koma': '4-Koma', 'Adaptation': 'Adaptación', 'Anthology': 'Antología', 'Award Winning': 'Premiado', 'Doujinshi': 'Doujinshi',
    'Fan Colored': 'Coloreado por fans', 'Full Color': 'A color', 'Long Strip': 'Tira larga', 'Official Colored': 'Color oficial', 'Oneshot': 'One-shot', 'Self-Published': 'Autopublicado', 'Web Comic': 'Webcómic',
    'Action': 'Acción', 'Adventure': 'Aventura', "Boys' Love": 'Boys’ Love', 'Comedy': 'Comedia', 'Crime': 'Crimen', 'Drama': 'Drama', 'Fantasy': 'Fantasía', "Girls' Love": 'Girls’ Love',
    'Historical': 'Histórico', 'Horror': 'Terror', 'Isekai': 'Isekai', 'Magical Girls': 'Chicas mágicas', 'Mecha': 'Mecha', 'Medical': 'Médico', 'Mystery': 'Misterio', 'Philosophical': 'Filosófico',
    'Psychological': 'Psicológico', 'Romance': 'Romance', 'Sci-Fi': 'Ciencia ficción', 'Slice of Life': 'Vida cotidiana', 'Sports': 'Deportes', 'Superhero': 'Superhéroes', 'Thriller': 'Suspenso',
    'Tragedy': 'Tragedia', 'Wuxia': 'Wuxia', 'Aliens': 'Extraterrestres', 'Animals': 'Animales', 'Cooking': 'Cocina', 'Crossdressing': 'Travestismo', 'Delinquents': 'Delincuentes', 'Demons': 'Demonios',
    'Genderswap': 'Cambio de sexo', 'Ghosts': 'Fantasmas', 'Gyaru': 'Gyaru', 'Harem': 'Harén', 'Incest': 'Incesto', 'Mafia': 'Mafia', 'Magic': 'Magia', 'Mahjong': 'Mahjong', 'Martial Arts': 'Artes marciales',
    'Military': 'Militar', 'Monster Girls': 'Chicas monstruo', 'Monsters': 'Monstruos', 'Music': 'Música', 'Ninja': 'Ninjas', 'Office Workers': 'Oficinistas', 'Police': 'Policía',
    'Post-Apocalyptic': 'Posapocalíptico', 'Reincarnation': 'Reencarnación', 'Reverse Harem': 'Harén inverso', 'Samurai': 'Samuráis', 'School Life': 'Vida escolar', 'Supernatural': 'Sobrenatural',
    'Survival': 'Supervivencia', 'Time Travel': 'Viajes en el tiempo', 'Traditional Games': 'Juegos tradicionales', 'Vampires': 'Vampiros', 'Video Games': 'Videojuegos', 'Villainess': 'Villana',
    'Virtual Reality': 'Realidad virtual', 'Zombies': 'Zombis', 'Detective': 'Detectives', 'Funny animals': 'Animales graciosos', 'Humor': 'Humor', 'Jungle': 'Selva', 'Science fiction': 'Ciencia ficción',
    'Teen': 'Juvenil', 'War': 'Guerra', 'Western': 'Oeste',

    // my list
    'Saved': 'Guardados', 'Reading': 'Leyendo', 'Shelves': 'Estantes', 'To read': 'Por leer', 'Last added': 'Últimos agregados', 'Your file': 'Tu archivo',
    'None yet. Open a title and tap the star to keep it here.': 'Nada todavía. Abre un título y toca la estrella para guardarlo aquí.', 'On this phone': 'En este teléfono',
    'This week': 'Esta semana', 'Earlier': 'Antes', 'Nothing here yet': 'Todavía no hay nada', 'New shelf': 'Nuevo estante', 'All shelves': 'Todos los estantes', 'Nothing on this shelf yet.': 'Este estante está vacío.', 'Add a title': 'Agregar un título', 'More': 'Más', '{x} of {n}': '{x} de {n}', 'On {x}': 'En {x}', 'From what you saved. A title is on one shelf at a time.': 'De lo que guardaste. Cada título está en un solo estante.', 'Only what you saved goes on a shelf, and nothing is saved yet. Open a title in the catalog and tap the star.': 'En un estante va lo que guardaste, y todavía no hay nada. Abre un título del catálogo y toca la estrella.',
    'Remove this shelf': 'Eliminar este estante', 'What you read shows here, at the page you left it.': 'Lo que lees aparece aquí, en la página donde lo dejaste.', 'Kept offline': 'Sin conexión',
    'Your files': 'Tus archivos', 'Add a CBZ, ZIP or PDF': 'Agregar un CBZ, ZIP o PDF', 'Shelf': 'Estante', 'None': 'Ninguno', 'Add': 'Agregar', 'Its name': 'Su nombre', 'Remove shelf': 'Eliminar estante',
    '{x} goes. Its titles stay in My list.': '{x} se elimina. Sus títulos siguen en Mi lista.', 'Keep it': 'Conservar', 'Remove': 'Eliminar',

    // settings
    'By type': 'Según el tipo', 'Left to right': 'De izquierda a derecha', 'Right to left': 'De derecha a izquierda', 'Top to bottom': 'De arriba abajo', 'How pages turn': 'Cómo pasan las páginas',
    'Manga right to left, manhwa and manhua top to bottom, comics left to right': 'Manga de derecha a izquierda, manhwa y manhua de arriba abajo, cómics de izquierda a derecha',
    'Unless you change it while reading': 'A menos que lo cambies al leer', 'Volume keys turn pages': 'Pasar páginas con el volumen', 'Down goes on, up goes back': 'Bajar avanza, subir retrocede',
    'On': 'Sí', 'Off': 'No', 'Data saver': 'Ahorro de datos', 'Smaller, less sharp pages from MangaDex': 'Páginas de MangaDex más livianas y menos nítidas', 'Private reading': 'Lectura privada',
    'Where you leave off isn’t being remembered': 'No se está recordando dónde quedas', 'Reads without remembering where you left off': 'Lee sin recordar dónde quedaste',
    'New chapter notifications': 'Avisos de capítulos nuevos', 'For the titles you saved, a few times a day, even with KOMA closed': 'De los títulos que guardaste, varias veces al día, aun con KOMA cerrado',
    'App lock': 'Bloqueo de la app', 'Asks for your fingerprint or the phone’s PIN': 'Pide tu huella o el PIN del teléfono', 'Blocked groups': 'Grupos bloqueados', 'Their chapters aren’t shown': 'Sus capítulos no se muestran',
    '+18 catalog': 'Catálogo +18', 'Turning it off also hides its titles from My list': 'Al quitarlo, sus títulos también se ocultan de Mi lista', 'Adult titles, on their own or with the rest': 'Títulos para adultos, solos o con los demás',
    'Lists of American comics, with your own key': 'Listas de cómics de Estados Unidos, con tu propia clave',
    'Titles and chapters come from MangaDex and its scanlation groups{more}. Pepper&amp;Carrot is by David Revoy, under the Creative Commons Attribution 4.0 licence. Scores and other names come from MangaBaka (CC BY-NC-SA 4.0), which joins AniList, MyAnimeList, Kitsu and others, and from MangaUpdates.':
      'Los títulos y capítulos vienen de MangaDex y sus grupos de traducción{more}. Pepper&amp;Carrot es de David Revoy, con licencia Creative Commons Atribución 4.0. Las calificaciones y los otros nombres vienen de MangaBaka (CC BY-NC-SA 4.0), que reúne AniList, MyAnimeList, Kitsu y otros, y de MangaUpdates.',
    ', and from the Internet Archive': ', y del Internet Archive',
    'It lists titles with explicit sexual content. Turn it on only if you are 18 or older.': 'Muestra títulos con contenido sexual explícito. Actívalo solo si tienes 18 años o más.', 'I’m 18 or older': 'Tengo 18 o más',
    'Tick a group to hide its chapters everywhere. Those already on this phone stay.': 'Marca un grupo para ocultar sus capítulos en todas partes. Los que ya están en este teléfono se quedan.', 'Done': 'Listo', 'Cancel': 'Cancelar', 'Save': 'Guardar',
    'Services': 'Servicios', 'Comic Vine key': 'Clave de Comic Vine', 'Metron name': 'Usuario de Metron', 'Metron password': 'Contraseña de Metron',
    'A key is free with an account at comicvine.gamespot.com/api; Metron’s name and password come from metron.cloud. They stay on this phone.':
      'La clave es gratis con una cuenta en comicvine.gamespot.com/api; el usuario y la contraseña de Metron vienen de metron.cloud. Se quedan en este teléfono.',
    'Android isn’t letting KOMA show notifications. Allow them in the phone’s settings, under Apps, KOMA, then try again.':
      'Android no deja que KOMA muestre avisos. Permítelos en los ajustes del teléfono, en Aplicaciones, KOMA, e intenta de nuevo.',
    'This phone has no screen lock. Set a PIN, pattern or fingerprint in its settings first.': 'Este teléfono no tiene bloqueo de pantalla. Primero pon un PIN, un patrón o una huella en sus ajustes.',
    'It’s off now, because this phone no longer has a screen lock.': 'Se desactivó, porque este teléfono ya no tiene bloqueo de pantalla.',

    // the backups
    'Backups': 'Copias', 'Last backup': 'Última copia', 'Signed in': 'Sesión iniciada', 'Your list, your place in each title and your settings, in one file.': 'Tu lista, dónde vas en cada título y tus ajustes, en un archivo.', 'Back up now': 'Hacer una copia ahora', 'Today': 'Hoy', 'Daily': 'Diaria', 'Weekly': 'Semanal', 'Monthly': 'Mensual', 'Save a backup file': 'Guardar una copia en un archivo',
    'Restore from a file': 'Restaurar desde un archivo', 'Google lets KOMA into Drive once Google Cloud has an Android client with exactly these two:': 'Google deja entrar a KOMA en Drive cuando Google Cloud tiene un cliente de Android con exactamente estos dos:',
    'Not connected': 'Sin conectar', 'Working': 'En proceso', 'Couldn’t connect. {x}': 'No se pudo conectar. {x}', 'Connect it once, then backups run on their own.': 'Conéctalo una vez y las copias se hacen solas.',
    'Google Drive': 'Google Drive', 'Connect Google Drive': 'Conectar Google Drive', 'None yet': 'Ninguna todavía', 'Last try failed. {x}': 'El último intento falló. {x}', '{x} in your Google Drive': '{x} en tu Google Drive', 'Nothing backed up yet': 'Todavía no hay ninguna copia',
    'Automatic backups': 'Copias automáticas', 'Wi-Fi only': 'Solo Wi-Fi', 'Any network': 'Cualquier red', 'Restore': 'Restaurar', 'Signed in as {x}': 'Sesión de {x}', 'Signed in to Google Drive': 'Sesión iniciada en Google Drive',
    'Disconnect': 'Desconectar', 'How often': 'Cada cuánto', 'Network': 'Red', 'Off backs up only when you tap the round button beside Backups.': 'Con No, la copia se hace solo al tocar el botón redondo junto a Copias.',
    'Automatic backups stop. What is already in your Google Drive stays there.': 'Las copias automáticas se detienen. Lo que ya está en tu Google Drive se queda ahí.',
    'It is added to what is here. Nothing is lost.': 'Se suma a lo que hay aquí. No se pierde nada.', 'From Google Drive': 'Desde Google Drive', 'From a file': 'Desde un archivo', 'Save a backup': 'Guardar una copia', 'Open a backup': 'Abrir una copia',
    'Saved. Your own files, chapters kept offline and service keys aren’t in it.': 'Guardada. No incluye tus archivos, los capítulos sin conexión ni las claves de los servicios.', 'It couldn’t be saved there. Try another folder.': 'No se pudo guardar ahí. Prueba en otra carpeta.',
    'The backup in your Google Drive can’t be read, so it was left as it is. Rename or delete it there to start a new one.': 'La copia de tu Google Drive no se puede leer, así que quedó como está. Cámbiale el nombre o elimínala allí para empezar otra.',
    'This file isn’t a KOMA backup.': 'Este archivo no es una copia de KOMA.', 'Added. It had {x}.': 'Agregada. Tenía {x}.',

    // chapters kept on the phone
    'Download': 'Descargar', 'Download, {x} on this phone': 'Descargar, {x} en este teléfono', 'Keeping {x}. Leave KOMA open.': 'Descargando {x}. Deja KOMA abierto.',
    'The next {n}': 'Los próximos {n}', 'All {n} from here on': 'Los {n} de aquí en adelante',
    'Stop keeping {x}': 'Cancelar {x}', 'Remove {x} you’ve read': 'Eliminar {x} que ya leíste', 'Remove all {n} ({x})': 'Eliminar los {n} ({x})', 'Nothing more to keep from here on.': 'No hay más para descargar de aquí en adelante.',
    'Waiting for a connection.': 'Esperando conexión.', '{x} of {title} couldn’t be kept. Try it again later.': 'No se pudo descargar {x} de {title}. Inténtalo más tarde.',
    'Files are added in the Android app.': 'Los archivos se agregan en la app de Android.', 'Remove file': 'Eliminar archivo', '{x} goes from KOMA. The file you added it from stays where it is.': '{x} sale de KOMA. El archivo original se queda donde está.',

    // a title's page
    'Chapter {n}': 'Capítulo {n}', 'One-shot': 'One-shot', 'The whole issue': 'El número completo', 'The whole file': 'El archivo completo', 'No group': 'Sin grupo', 'New': 'Nuevo', 'on this phone': 'en este teléfono',
    'From': 'Origen', 'Read in': 'Idiomas', 'Issues': 'Números', 'Chapters': 'Capítulos', '{n} of 10': '{n} de 10', 'Back': 'Volver', 'Remove this file': 'Eliminar este archivo', 'Save to My list': 'Guardar en Mi lista',
    '{n} of {x}': '{n} de {x}', 'Continue {x}': 'Continuar {x}', 'Start reading': 'Empezar a leer', 'Shelf: {x}': 'Estante: {x}', 'Put on a shelf': 'Poner en un estante', 'Show less': 'Leer menos', 'Read more': 'Leer más',
    'Clear reading history': 'Borrar historial', 'KOMA forgets where you left off in {x} and which chapters you read. Bookmarks and downloads stay.':
      'KOMA olvida dónde quedaste en {x} y qué capítulos leíste. Los marcadores y las descargas se quedan.',
    'Also known as': 'También conocido como', '{x}, and {n} more': '{x} y {n} más', 'Bookmarks': 'Marcadores', 'Bookmark': 'Marcador', 'Newest first': 'Recientes primero', 'Oldest first': 'Antiguos primero',
    'Missing chapter {x}': 'Falta el capítulo {x}', 'Missing chapters {x}': 'Faltan los capítulos {x}', '{x} and more': '{x} y más', 'Only what is on this phone. ': 'Solo lo que está en este teléfono. ', 
    'The chapters here are from groups you blocked.': 'Los capítulos que hay son de grupos que bloqueaste.', 'Comic Vine tells about this series but has no pages, and there is no free copy of it to read here.': 'Comic Vine informa sobre esta serie pero no tiene sus páginas, y no hay una copia libre para leerla aquí.', 'None to read here in Spanish or English.': 'No hay ninguno para leer aquí en español ni en inglés.', '{n} more': '{n} más',
    '{x} has the most to read here; the ones it lacks come from the other.': '{x} tiene más capítulos aquí; los que le faltan vienen del otro.', '{x} has the chapters you picked; the ones it lacks come from the other.': '{x} es el que elegiste; los que le faltan vienen del otro.',
    'Translation groups': 'Grupos de traducción', '{n} blocked': '{n} bloqueados', 'Similar titles': 'Títulos parecidos', 'Its readers also liked': 'A sus lectores también les gustó', 'Same author': 'Mismo autor', 'Its readers’ pick': 'Favorito de sus lectores',
    'This chapter isn’t there to read any more.': 'Este capítulo ya no está para leer.',

    // the reader
    'Right': 'Derecha', 'Left': 'Izquierda', 'Down': 'Abajo', 'Bookmark this page': 'Marcar esta página', 'Reading options': 'Opciones de lectura', 'Dim the page': 'Oscurecer la página', 'Auto scroll': 'Automático', 'Previous chapter': 'Capítulo anterior',
    'Page': 'Página', 'Next chapter': 'Capítulo siguiente', 'Show the controls': 'Mostrar los controles', 'This chapter isn’t in the app.': 'Este capítulo no está en la app.', 'The end': 'Fin',
    '{x}, {left} to go.': '{x}, faltan {left}.', '{x}. That’s the last one for now.': '{x}. Es el último por ahora.', 'Next': 'Siguiente', 'Back to the title': 'Volver al título', 'By {x}, on MangaDex': 'Por {x}, en MangaDex', 'By {x}': 'Por {x}',
    'From the Internet Archive': 'Del Internet Archive', 'Your own file': 'Tu propio archivo', 'Page {n}': 'Página {n}', 'Page {n} didn’t load.': 'La página {n} no cargó.', 'Go to the bookmark on page {n}': 'Ir al marcador de la página {n}',
    'Slow': 'Lento', 'Medium': 'Medio', 'Fast': 'Rápido',

    // what the services answer
    'No connection. Check the network and try again.': 'Sin conexión. Revisa la red e intenta de nuevo.', 'This title or chapter is no longer there.': 'Este título o capítulo ya no está.', 'Too many requests. Wait a minute and try again.': 'Demasiadas solicitudes. Espera un minuto e intenta de nuevo.',
    'The service answered with an error ({n}). Try again later.': 'El servicio respondió con un error ({n}). Inténtalo más tarde.', 'The service sent something KOMA can’t read. Try again later.': 'El servicio envió algo que KOMA no puede leer. Inténtalo más tarde.',
    'Not available here': 'No disponible aquí', 'Only in {n} other languages': 'Solo en otros {n} idiomas', 'Only in {x}': 'Solo en {x}', 'This title is no longer there.': 'Este título ya no está.', 'This chapter has no pages here.': 'Este capítulo no tiene páginas aquí.',
    'The Archive has no page pictures for this one.': 'El Archive no tiene las páginas de este.', 'Comic Vine doesn’t accept this key.': 'Comic Vine no acepta esta clave.', 'Comic Vine can’t answer now. Try again later.': 'Comic Vine no puede responder ahora. Inténtalo más tarde.',
    'Metron doesn’t accept this name and password. Check them in Settings.': 'Metron no acepta este usuario y contraseña. Revísalos en Ajustes.', 'Comic Vine lists the series of Marvel, DC and the rest. It needs your own key, free with an account there.': 'Comic Vine tiene la lista de series de Marvel, DC y las demás. Necesita tu propia clave, gratis con una cuenta allí.',
    'A young witch, Pepper, and her cat, Carrot, in a world of potions, magic and strange creatures.\nBy David Revoy, free to share under the Creative Commons Attribution 4.0 licence. Each episode ends with its credits.':
      'Una joven bruja, Pepper, y su gato, Carrot, en un mundo de pociones, magia y criaturas extrañas.\nDe David Revoy, libre para compartir con licencia Creative Commons Atribución 4.0. Cada episodio termina con sus créditos.',
  };

  /** Count words: [English one, English many, Spanish one, Spanish many]. */
  const NOUNS = {
    chapter: ['chapter', 'chapters', 'capítulo', 'capítulos'], title: ['title', 'titles', 'título', 'títulos'], filter: ['filter', 'filters', 'filtro', 'filtros'], page: ['page', 'pages', 'página', 'páginas'],
    backup: ['backup', 'backups', 'respaldo', 'respaldos'], 'saved title': ['saved title', 'saved titles', 'título guardado', 'títulos guardados'],
  };

  let lang = 'en', locale = 'en';
  /** es, es-CO and es-419 are all Spanish; numbers and dates are written as they are there. */
  function speak(own) {
    lang = /^es(?![a-z])/i.test(own) ? 'es' : 'en';
    locale = lang === 'es' ? own : 'en';
  }
  const nav = typeof navigator === 'undefined' ? {} : navigator, app = root.KomikuAndroid;
  speak(String((app && app.locale && app.locale()) || (nav.languages && nav.languages[0]) || nav.language || ''));

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function T(phrase, vars) {
    const out = lang === 'es' && has(ES, phrase) ? ES[phrase] : phrase;
    return vars ? out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m)) : out;
  }
  const number = (n) => n.toLocaleString(locale);
  const many = (n, noun) => `${number(n)} ${NOUNS[noun][(lang === 'es' ? 2 : 0) + (n === 1 ? 0 : 1)]}`;
  /** The word between the last two of a list; Spanish says e before an i: Acción e Isekai. */
  const and = (next) => (lang === 'es' && /^h?i(?!e)/i.test(next) ? ' e ' : T(' and '));

  const I18n = { T, many, number, and, speak, ES, NOUNS, get lang() { return lang; }, get locale() { return locale; } };
  root.I18n = I18n;
  if (typeof module !== 'undefined') module.exports = I18n;
})(typeof window !== 'undefined' ? window : globalThis);
