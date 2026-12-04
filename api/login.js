const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { obtenerSql } = require('./_db');
const { DURACION_SEGUNDOS, cookieDeSesion, mismoOrigen } = require('./_auth');

// Límite de intentos fallidos por IP + usuario.
const MAX_INTENTOS = 5;
const VENTANA_MINUTOS = 15;

// Hash falso: se compara igual cuando el usuario no existe, para que
// la respuesta tarde lo mismo y no se pueda adivinar qué usuarios hay.
const HASH_FALSO = bcrypt.hashSync('clave-falsa-para-igualar-tiempos', 10);

function ipDelPedido(req) {
  const reenviada = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return reenviada || (req.socket && req.socket.remoteAddress) || 'desconocida';
}

async function asegurarTablaIntentos(sql) {
  await sql`
    create table if not exists login_intentos (
      clave text not null,
      creado timestamptz not null default now()
    )`;
}

async function contarIntentos(sql, clave) {
  const filas = await sql`
    select count(*)::int as n from login_intentos
    where clave = ${clave}
      and creado > now() - (${VENTANA_MINUTOS}::int * interval '1 minute')`;
  return filas[0].n;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido' });
  }

  if (!mismoOrigen(req)) return res.status(403).json({ error: 'Origen no permitido' });

  const { usuario, password } = req.body || {};
  if (typeof usuario !== 'string' || typeof password !== 'string' || !usuario.trim() || !password) {
    return res.status(400).json({ error: 'Faltan datos' });
  }

  if (!process.env.JWT_SECRET) {
    console.error('Falta la variable de entorno JWT_SECRET');
    return res.status(500).json({ error: 'El servidor no está configurado' });
  }

  try {
    const sql = obtenerSql();
    const nombre = usuario.trim();
    const clave = ipDelPedido(req) + '|' + nombre.toLowerCase();

    await asegurarTablaIntentos(sql);
    if (await contarIntentos(sql, clave) >= MAX_INTENTOS) {
      return res.status(429).json({
        error: 'Demasiados intentos. Esperá ' + VENTANA_MINUTOS + ' minutos y probá de nuevo.',
      });
    }

    const filas = await sql`
      select id, usuario, password_hash, rol from usuarios where usuario = ${nombre}`;
    const user = filas[0];
    const coincide = await bcrypt.compare(password, user ? user.password_hash : HASH_FALSO);

    if (!user || !coincide) {
      await sql`insert into login_intentos (clave) values (${clave})`;
      await sql`delete from login_intentos where creado < now() - interval '1 day'`;
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }

    await sql`delete from login_intentos where clave = ${clave}`;

    const token = jwt.sign(
      { id: user.id, usuario: user.usuario, rol: user.rol },
      process.env.JWT_SECRET,
      { expiresIn: DURACION_SEGUNDOS }
    );

    res.setHeader('Set-Cookie', cookieDeSesion(token));
    return res.status(200).json({ ok: true, usuario: user.usuario, rol: user.rol });
  } catch (error) {
    console.error('Error en /api/login:', error);
    return res.status(500).json({ error: 'No se pudo iniciar sesión. Probá de nuevo en un rato.' });
  }
};
