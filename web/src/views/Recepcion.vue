<script setup>
// Inicio de recepción: quién entra hoy, qué se rechazó y búsqueda rápida de credenciales
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { supabase } from '../lib/supabase'
import { edificio, etiquetaZona } from '../lib/mqtt'
import { hora } from '../lib/formato'
import KpiTile from '../components/KpiTile.vue'

const TIPOS = { empleado: 'Empleado', visitante: 'Visitante', proveedor: 'Proveedor' }
const credenciales = ref([])
const permisos = ref([])
const zonas = ref([])
const hoy = ref([])          // accesos de hoy
const busqueda = ref('')
const error = ref('')
let refresco

async function cargar() {
  const inicio = new Date(); inicio.setHours(0, 0, 0, 0)
  const [c, p, z, a] = await Promise.all([
    supabase.from('credenciales').select('*').order('codigo'),
    supabase.from('credencial_zonas').select('credencial_id, zona_id'),
    supabase.from('zonas').select('id, piso, nombre').order('piso'),
    supabase.from('accesos').select('id, permitido, fecha, credencial_id, credenciales(codigo, titular, tipo), zonas(nombre, piso)')
      .gte('fecha', inicio.toISOString()).order('fecha', { ascending: false }).limit(1000),
  ])
  error.value = c.error?.message ?? a.error?.message ?? ''
  credenciales.value = c.data ?? []
  permisos.value = p.data ?? []
  zonas.value = z.data ?? []
  hoy.value = a.data ?? []
}
onMounted(() => { cargar(); refresco = setInterval(cargar, 30000) })
onUnmounted(() => clearInterval(refresco))

const rechazados = computed(() => hoy.value.filter((a) => !a.permitido))
const personasHoy = computed(() => new Set(hoy.value.filter((a) => a.permitido).map((a) => a.credencial_id)).size)
const visitantes = computed(() => credenciales.value.filter((c) => c.activa && c.tipo === 'visitante').length)

// Accesos por hora del día, para ver la afluencia
const porHora = computed(() => {
  const h = Array(24).fill(0)
  for (const a of hoy.value) h[new Date(a.fecha).getHours()]++
  return h
})
const maxHora = computed(() => Math.max(...porHora.value, 1))
const horaActual = new Date().getHours()

const resultados = computed(() => {
  const f = busqueda.value.trim().toLowerCase()
  if (f.length < 2) return []
  return credenciales.value.filter((c) => `${c.codigo} ${c.titular}`.toLowerCase().includes(f)).slice(0, 5)
})
const zonasDe = (cid) => zonas.value.filter((z) => permisos.value.some((p) => p.credencial_id === cid && p.zona_id === z.id))
const ultimoAcceso = (cid) => hoy.value.find((a) => a.credencial_id === cid)
const alarmas = computed(() => Object.keys(edificio.humo))
</script>

<template>
  <div class="space-y-5">
    <p v-if="error" role="status" class="panel px-4 py-3 text-sm border-alarma text-alarma">No se pudieron leer los accesos: {{ error }}</p>

    <section v-if="alarmas.length" class="panel p-5 border-alarma ring-1 ring-alarma/30" role="alert">
      <h2 class="font-semibold text-alarma">Alarma de humo en {{ alarmas.map(etiquetaZona).join(', ') }}</h2>
      <p class="text-sm mt-1">No permitas el acceso a ese piso y sigue el protocolo de evacuación hasta que mantenimiento la marque como atendida.</p>
    </section>

    <section class="grid gap-4 grid-cols-2 xl:grid-cols-4">
      <KpiTile titulo="Accesos hoy" :valor="hoy.length" :decimales="0" color="#0099cc" :nota="personasHoy === 1 ? '1 credencial distinta' : `${personasHoy} credenciales distintas`"><template #visual><div class="mt-3 h-9" /></template></KpiTile>
      <KpiTile titulo="Rechazados hoy" :valor="rechazados.length" :decimales="0" :alerta="rechazados.length > 0" color="#e5484d" nota="Revisa si alguien necesita permiso"><template #visual><div class="mt-3 h-9" /></template></KpiTile>
      <KpiTile titulo="Credenciales activas" :valor="credenciales.filter((c) => c.activa).length" :decimales="0" color="#00c99c" :nota="`de ${credenciales.length} registradas`"><template #visual><div class="mt-3 h-9" /></template></KpiTile>
      <KpiTile titulo="Visitantes con credencial" :valor="visitantes" :decimales="0" color="#8fcbe9" nota="Credenciales de visitante activas"><template #visual><div class="mt-3 h-9" /></template></KpiTile>
    </section>

    <section class="grid gap-5 lg:grid-cols-[1fr_1fr]">
      <div class="panel p-5">
        <h2 class="font-semibold mb-3">Buscar credencial</h2>
        <input v-model="busqueda" type="search" class="input" placeholder="Código o nombre, por ejemplo TA-0012 o Pérez" aria-label="Buscar credencial" />
        <ul v-if="resultados.length" class="mt-4 space-y-3">
          <li v-for="c in resultados" :key="c.id" class="rounded-md border p-4" :class="c.activa ? 'border-losa' : 'border-alarma/50'">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-xs px-1.5 py-0.5 rounded bg-fondo text-grafito">{{ c.codigo }}</span>
              <span class="font-medium">{{ c.titular }}</span>
              <span class="text-sm text-grafito">{{ TIPOS[c.tipo] }}</span>
              <span class="ml-auto text-xs font-medium" :class="c.activa ? 'text-menta' : 'text-alarma'">{{ c.activa ? 'Activa' : 'Desactivada' }}</span>
            </div>
            <p class="mt-2 text-sm text-grafito">Puede entrar a: {{ zonasDe(c.id).map((z) => `P${z.piso} ${z.nombre}`).join(', ') || 'ninguna zona' }}</p>
            <p class="text-sm text-grafito">{{ ultimoAcceso(c.id) ? `Último intento hoy: ${hora(ultimoAcceso(c.id).fecha)} en ${ultimoAcceso(c.id).zonas?.nombre} (${ultimoAcceso(c.id).permitido ? 'permitido' : 'rechazado'})` : 'Sin intentos hoy' }}</p>
          </li>
        </ul>
        <p v-else-if="busqueda.trim().length >= 2" class="mt-4 text-sm text-grafito">Ninguna credencial coincide. Puedes darla de alta en <RouterLink to="/accesos" class="text-cian">Control de accesos</RouterLink>.</p>
        <p v-else class="mt-4 text-sm text-grafito">Escribe al menos 2 letras. Para crear credenciales o cambiar zonas, usa <RouterLink to="/accesos" class="text-cian">Control de accesos</RouterLink>.</p>
      </div>

      <div class="panel p-5">
        <h2 class="font-semibold mb-1">Afluencia de hoy</h2>
        <p class="text-xs text-grafito mb-4">Accesos por hora</p>
        <div class="h-40 flex items-end gap-[3px]" role="img" :aria-label="`Accesos por hora; la hora con más fue a las ${porHora.indexOf(maxHora)}:00`">
          <div v-for="(n, h) in porHora" :key="h" class="flex-1 flex flex-col items-center justify-end h-full" :title="`${h}:00, ${n} accesos`">
            <span class="w-full rounded-t-sm transition-all duration-700" :class="h === horaActual ? 'bg-cian' : 'bg-cian/40'" :style="{ height: `${(n / maxHora) * 100}%` }" />
          </div>
        </div>
        <div class="flex justify-between text-[11px] text-grafito mt-1"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>23 h</span></div>
      </div>
    </section>

    <section class="panel overflow-x-auto">
      <h2 class="font-semibold px-4 pt-4 pb-3">Rechazados hoy</h2>
      <table class="w-full text-sm">
        <thead class="text-left text-grafito border-y border-losa bg-fondo/60">
          <tr><th class="px-4 py-2 font-medium">Hora</th><th class="px-4 py-2 font-medium">Credencial</th><th class="px-4 py-2 font-medium">Puerta</th></tr>
        </thead>
        <tbody class="divide-y divide-losa">
          <tr v-for="a in rechazados.slice(0, 15)" :key="a.id">
            <td class="px-4 py-2 tabular-nums">{{ hora(a.fecha) }}</td>
            <td class="px-4 py-2">{{ a.credenciales?.codigo }} <span class="text-grafito">{{ a.credenciales?.titular }}</span></td>
            <td class="px-4 py-2 whitespace-nowrap">Piso {{ a.zonas?.piso }}, {{ a.zonas?.nombre }}</td>
          </tr>
          <tr v-if="!rechazados.length"><td colspan="3" class="px-4 py-6 text-grafito">Ningún acceso rechazado hoy.</td></tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
