// Conexión perezosa a la base: se crea al primer uso (dentro del handler),
// así un error de configuración se captura y responde con un mensaje claro
// en vez de romper la función al cargarse.
const { neon } = require('@neondatabase/serverless');

let sql = null;

function obtenerSql() {
  if (sql) return sql;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error('Falta la variable de entorno DATABASE_URL (o POSTGRES_URL)');
  sql = neon(url);
  return sql;
}

module.exports = { obtenerSql };
