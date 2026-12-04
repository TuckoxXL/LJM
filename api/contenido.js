// Textos editables del sitio.
//   GET  /api/contenido?pagina=index          -> { contenido: { clave: valor } }   (público)
//   POST /api/contenido { pagina, cambios }    -> guarda cambios                    (solo admin)
//        cambios = { clave: "texto nuevo" }    (si el valor es null, vuelve al texto original)
//   POST /api/contenido { pagina, restablecer: true } -> borra todos los cambios de esa página
const { obtenerSql } = require('./_db');
const { obtenerSesion, mismoOrigen } = require('./_auth');

const PAGINA_VALIDA = /^[a-z0-9-]{1,40}$/;
const CLAVE_VALIDA = /^[a-zA-Z0-9_.-]{1,80}$/;
const MAX_LARGO_VALOR = 100000;
const MAX_CAMBIOS = 300;

let tablaLista = false;

async function asegurarTabla() {
  if (tablaLista) return;
  const sql = obtenerSql();
  await sql`
    create table if not exists contenido (
      pagina text not null,
      clave text not null,
      valor text not null,
      actualizado timestamptz not null default now(),
      actualizado_por text,
      primary key (pagina, clave)
    )`;
  tablaLista = true;
}

async function leerPagina(pagina) {
  const sql = obtenerSql();
  const filas = await sql`select clave, valor from contenido where pagina = ${pagina}`;
  const contenido = {};
  for (const fila of filas) contenido[fila.clave] = fila.valor;
  return contenido;
}

function tablaNoExiste(error) {
  return error && error.code === '42P01';
}

async function manejarGet(req, res) {
  const pagina = String((req.query && req.query.pagina) || '');
  if (!PAGINA_VALIDA.test(pagina)) return res.status(400).json({ error: 'Página inválida' });

  try {
    return res.status(200).json({ contenido: await leerPagina(pagina) });
  } catch (error) {
    // Si todavía nadie guardó nada, la tabla no existe: no hay cambios que mostrar.
    if (tablaNoExiste(error)) return res.status(200).json({ contenido: {} });
    throw error;
  }
}

async function manejarPost(req, res) {
  const sql = obtenerSql();
  if (!mismoOrigen(req)) return res.status(403).json({ error: 'Origen no permitido' });

  const sesion = obtenerSesion(req);
  if (!sesion) return res.status(401).json({ error: 'Tu sesión venció. Volvé a iniciar sesión.' });

  // Se vuelve a consultar el rol en la base por si le sacaron el admin a alguien.
  const usuarios = await sql`select rol from usuarios where id = ${sesion.id}`;
  if (!usuarios[0] || usuarios[0].rol !== 'admin') {
    return res.status(403).json({ error: 'Solo los administradores pueden editar.' });
  }

  const { pagina, cambios, restablecer } = req.body || {};
  if (typeof pagina !== 'string' || !PAGINA_VALIDA.test(pagina)) {
    return res.status(400).json({ error: 'Página inválida' });
  }

  await asegurarTabla();

  if (restablecer === true) {
    await sql`delete from contenido where pagina = ${pagina}`;
    return res.status(200).json({ ok: true, contenido: {} });
  }

  if (!cambios || typeof cambios !== 'object' || Array.isArray(cambios)) {
    return res.status(400).json({ error: 'No llegaron cambios' });
  }

  const entradas = Object.entries(cambios);
  if (entradas.length === 0) return res.status(400).json({ error: 'No llegaron cambios' });
  if (entradas.length > MAX_CAMBIOS) return res.status(400).json({ error: 'Demasiados cambios juntos' });

  for (const [clave, valor] of entradas) {
    if (!CLAVE_VALIDA.test(clave)) return res.status(400).json({ error: `Clave inválida: ${clave}` });
    if (valor !== null && typeof valor !== 'string') {
      return res.status(400).json({ error: `Valor inválido en ${clave}` });
    }
    if (typeof valor === 'string' && valor.length > MAX_LARGO_VALOR) {
      return res.status(400).json({ error: `El texto de ${clave} es demasiado largo` });
    }
  }

  const consultas = entradas.map(([clave, valor]) => (
    valor === null
      ? sql`delete from contenido where pagina = ${pagina} and clave = ${clave}`
      : sql`
          insert into contenido (pagina, clave, valor, actualizado_por)
          values (${pagina}, ${clave}, ${valor}, ${sesion.usuario})
          on conflict (pagina, clave) do update
            set valor = excluded.valor,
                actualizado = now(),
                actualizado_por = excluded.actualizado_por`
  ));

  await sql.transaction(consultas);

  return res.status(200).json({ ok: true, contenido: await leerPagina(pagina) });
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  try {
    if (req.method === 'GET') return await manejarGet(req, res);
    if (req.method === 'POST') return await manejarPost(req, res);

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (error) {
    console.error('Error en /api/contenido:', error);
    return res.status(500).json({ error: 'Error del servidor. Probá de nuevo en un rato.' });
  }
};
