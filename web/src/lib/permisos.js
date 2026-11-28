// Qué ve y qué puede hacer cada rol (HU-02).
// Un solo lugar para el menú, las rutas y los botones: lo que no es del rol no se muestra.
// La base de datos aplica las mismas reglas con RLS (migraciones 002 y 003).

export const ROLES = {
  admin: {
    nombre: 'Administrador',
    inicio: '/',
    rutas: ['/', '/iluminacion', '/climatizacion', '/energia', '/seguridad', '/accesos', '/usuarios'],
    acciones: ['luces', 'hvac', 'alarmas.atender', 'alarmas.simular', 'credenciales', 'lector', 'exportar'],
  },
  operador: {
    nombre: 'Operador',
    inicio: '/',
    rutas: ['/', '/iluminacion', '/climatizacion', '/energia', '/seguridad', '/accesos'],
    acciones: ['luces', 'hvac', 'alarmas.atender', 'lector', 'exportar'],
  },
  tecnico: {
    nombre: 'Técnico',
    inicio: '/mantenimiento',
    rutas: ['/mantenimiento', '/climatizacion', '/energia', '/seguridad'],
    acciones: ['alarmas.atender'],
  },
  recepcion: {
    nombre: 'Recepción',
    inicio: '/recepcion',
    rutas: ['/recepcion', '/accesos', '/seguridad'],
    acciones: ['credenciales', 'lector'],
  },
  inquilino: {
    nombre: 'Inquilino',
    inicio: '/mi-piso',
    rutas: ['/mi-piso'],
    acciones: [],
  },
}

export const nombreRol = (rol) => ROLES[rol]?.nombre ?? rol
export const inicioDe = (rol) => ROLES[rol]?.inicio ?? '/login'
export const veRuta = (rol, ruta) => !!ROLES[rol]?.rutas.includes(ruta)
export const puede = (rol, accion) => !!ROLES[rol]?.acciones.includes(accion)
