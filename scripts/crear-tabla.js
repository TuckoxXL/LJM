require('dotenv').config({ path: '.env.local' });
const { neon } = require('@neondatabase/serverless');

const sql = neon(process.env.DATABASE_URL || process.env.POSTGRES_URL);

(async () => {
  await sql`
    create table if not exists usuarios (
      id serial primary key,
      usuario text unique not null,
      password_hash text not null,
      rol text not null default 'user',
      creado timestamptz default now()
    )`;
  console.log('Tabla usuarios lista');

  // Textos que el admin edita desde la página (la API también la crea sola la primera vez).
  await sql`
    create table if not exists contenido (
      pagina text not null,
      clave text not null,
      valor text not null,
      actualizado timestamptz not null default now(),
      actualizado_por text,
      primary key (pagina, clave)
    )`;
  console.log('Tabla contenido lista');

  // Intentos fallidos de login (límite contra adivinar contraseñas).
  await sql`
    create table if not exists login_intentos (
      clave text not null,
      creado timestamptz not null default now()
    )`;
  console.log('Tabla login_intentos lista');
})();
