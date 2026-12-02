// =====================================================================
//  CONFIGURACIÓN · rellena los dos primeros datos con los de tu proyecto
//  Supabase > Project Settings > API (o botón "Connect")
// =====================================================================
export const CONFIG = {
  SUPABASE_URL: 'https://zpwiuzxbkpxfzunlmsic.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpwd2l1enhia3B4Znp1bmxtc2ljIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxODI4NDMsImV4cCI6MjExMTc1ODg0M30.Fw_pbNCXmneX-Xq7zTm8fZxw5X5OabUqhnDhUv65Zws',

  // Los usuarios entran con "usuario" + contraseña. Por dentro, Supabase
  // los guarda como usuario@DOMINIO. No se envía ningún correo a esa dirección.
  DOMINIO_USUARIOS: 'usuarios.cdbadajozb.app',

  // Clave PÚBLICA de los avisos al móvil (la privada va solo en Supabase, ver guía)
  VAPID_PUBLIC_KEY: 'BEJVRqhoEaiMGhV703cgeF_HmVMmdhqdS1sw94hq0NS8ZVsydMRItCIm-FT974kgcWZjsDC-5JYHbRYwVauNdlA',

  // Datos que se usan en el modo demostración y en la pantalla de entrada
  NOMBRE_CLUB: 'C.D. Badajoz',
  NOMBRE_EQUIPO: 'C.D. Badajoz B',
  TEMPORADA: '2026-2027',
  COMPETICION: 'Liga Alma · Primera División Extremeña · Grupo 5',
  EQUIPO_EN_ACTAS: 'BADAJOZ B',
};
