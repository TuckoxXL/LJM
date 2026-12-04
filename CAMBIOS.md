# Cambios

## Sesión
- Al iniciar sesión, el botón pasa a **Cerrar sesión** (en todas las páginas).
- Nuevos endpoints: `/api/sesion` (quién está logueado) y `/api/logout`.
- `/api/login` ahora responde con un mensaje claro si falla la base, en vez de romperse.

## Modo edición (solo admin)
- Abajo aparece una barra **ADMIN** con el botón **✎ Editar página**.
- Todos los textos con borde punteado se editan haciendo clic. Enter termina, Ctrl+S guarda.
- En las ediciones 2024/2025/2026 está **Editar ternas**: nombres, candidatos, votos,
  ganador/empate/ganador oficial, agregar, quitar y ordenar ternas.
- **Guardar** publica para todos. **Descartar** deshace lo que no guardaste.
  **Restaurar original** vuelve la página a los textos del HTML.
- Lo editado se guarda en la tabla `contenido` de Neon. La API la crea sola
  la primera vez que guardás (o corré `node scripts/crear-tabla.js`).

## Otros
- Modo claro / oscuro con el botón ☀/☾ del header (se recuerda).
- Página `edicion-2026.html` nueva (antes estaba vacía), enlazada desde el inicio.
- Avisos en pantalla en lugar de `alert()`, favicon, header fijo en el inicio.

## Para agregar un texto editable nuevo
Ponele `data-edit="una-clave-unica"` al elemento (que no tenga otras etiquetas adentro).

## Seguridad del login
- La conexión a la base se crea al usar la API (`api/_db.js`): si falta `DATABASE_URL`
  ahora responde con un error claro en vez de romper la función al cargarse.
- Máximo 5 intentos fallidos cada 15 minutos por IP + usuario (tabla `login_intentos`,
  se crea sola o con `node scripts/crear-tabla.js`). Responde 429 al pasarse.
- Si el usuario no existe también se compara contra un hash falso, para que la
  respuesta tarde igual y no se pueda saber qué usuarios existen.

## Mensajes de error
- Si el servidor devuelve un error como objeto (por ejemplo, de la plataforma), ahora se muestra
  su mensaje y código en vez de "[object Object]".

## Pantalla de carga
- Logo LJM (`img/logo-ljm.webp`) con anillo de radar, barrido de luz y barra de progreso real.
- La primera visita de la sesión muestra la animación completa (~2,6 s); al cambiar de página
  es una versión corta (~0,8 s). Se cierra cuando la página y los textos editables ya cargaron.
- Respeta «reducir movimiento» del sistema y se oculta sola a los 9 s si falla el JS.
- Archivos: `js/carga.js`, estilos al final de `Css/sitio.css`, y el bloque `#ma-carga`
  al comienzo del `<body>` de cada página.
