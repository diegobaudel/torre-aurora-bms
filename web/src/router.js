import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from './stores/auth'

const routes = [
  { path: '/login', component: () => import('./views/Login.vue'), meta: { publica: true } },
  { path: '/', component: () => import('./views/Dashboard.vue') },
  { path: '/iluminacion', component: () => import('./views/Iluminacion.vue') },
  { path: '/climatizacion', component: () => import('./views/Climatizacion.vue') },
  { path: '/energia', component: () => import('./views/Energia.vue') },
  { path: '/seguridad', component: () => import('./views/Seguridad.vue') },
  { path: '/accesos', component: () => import('./views/Accesos.vue') },
  { path: '/usuarios', component: () => import('./views/Usuarios.vue') },
  { path: '/mantenimiento', component: () => import('./views/Mantenimiento.vue') },
  { path: '/recepcion', component: () => import('./views/Recepcion.vue') },
  { path: '/mi-piso', component: () => import('./views/MiPiso.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({ history: createWebHistory(), routes })

// HU-01: nadie entra sin sesión; cada rol ve solo lo suyo (HU-02)
router.beforeEach((to) => {
  const auth = useAuth()
  if (to.meta.publica) return auth.usuario && auth.perfil ? auth.inicio : true
  if (!auth.usuario || !auth.perfil) return '/login'
  // Una ruta que no es del rol lo manda a su propia pantalla de inicio (lib/permisos.js)
  if (!auth.ve(to.path)) return auth.inicio
  return true
})

export default router
