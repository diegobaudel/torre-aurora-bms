<script setup>
// Inicio del técnico: lo que necesita revisar o reparar, sin controles de operación
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { supabase } from '../lib/supabase'
import { edificio, PISOS, etiquetaZona } from '../lib/mqtt'
import { useAlarmas } from '../lib/useAlarmas'
import { useAuth } from '../stores/auth'
import { colorTemp, hora } from '../lib/formato'
import KpiTile from '../components/KpiTile.vue'

const auth = useAuth()
const { atender } = useAlarmas()
const TOLERANCIA = 2

const config = ref({})
const pendientes = ref([])   // alarmas registradas sin atender
const notas = ref({})
const msg = ref({ txt: '', error: false })
const ahora = ref(Date.now())
let reloj

async function cargar() {
  const [{ data: cfg }, { data: pen, error }] = await Promise.all([
    supabase.from('hvac_config').select('piso, objetivo'),
    supabase.from('alarmas').select('id, tipo, inicio, zonas(nombre, piso, clave)')
      .is('atendida_en', null).order('inicio', { ascending: false }).limit(20),
  ])
  for (const c of cfg ?? []) config.value[c.piso] = Number(c.objetivo)
  if (error) msg.value = { txt: `No se pudieron leer las alarmas: ${error.message}`, error: true }
  pendientes.value = pen ?? []
}
onMounted(() => { cargar(); reloj = setInterval(() => (ahora.value = Date.now()), 1000) })
onUnmounted(() => clearInterval(reloj))

const objetivo = (p) => Number(edificio.objetivo[p] ?? config.value[p] ?? 23)
const pisos = computed(() => PISOS.map((p) => {
  const t = edificio.temp[p] !== undefined ? Number(edificio.temp[p]) : null
  const d = t === null ? null : t - objetivo(p)
  return { p, t, d, fuera: d !== null && Math.abs(d) > TOLERANCIA, kwh: edificio.energia[p] ? Number(edificio.energia[p]) : null }
}))
const registros = computed(() => pendientes.value.filter((x) => !edificio.humo[x.zonas?.clave]).slice(0, 6))
const fuera = computed(() => pisos.value.filter((x) => x.fuera))
const activas = computed(() => Object.entries(edificio.humo).map(([clave, inicio]) => ({ clave, inicio })))
const segundos = computed(() => (edificio.ultimaViva ? Math.round((ahora.value - edificio.ultimaViva) / 1000) : null))

async function marcarActiva(clave) {
  const err = await atender(clave, notas.value[clave])
  msg.value = err ? { txt: err, error: true } : { txt: `Alarma de ${etiquetaZona(clave)} atendida`, error: false }
  delete notas.value[clave]
  cargar()
}

// Alarmas que quedaron registradas sin atender (por ejemplo, de días anteriores)
async function marcarRegistro(a) {
  const { error } = await supabase.from('alarmas')
    .update({ atendida_en: new Date().toISOString(), atendida_por: auth.usuario.id, nota: notas.value[a.id] || 'Revisada por mantenimiento' })
    .eq('id', a.id)
  msg.value = error ? { txt: error.message, error: true } : { txt: `Alarma del piso ${a.zonas?.piso}, ${a.zonas?.nombre} cerrada`, error: false }
  delete notas.value[a.id]
  cargar()
}
const fmt = (d) => new Date(d).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
</script>

<template>
  <div class="space-y-5">
    <p v-if="msg.txt" role="status" class="panel px-4 py-3 text-sm" :class="msg.error ? 'border-alarma text-alarma' : 'border-menta text-menta'">{{ msg.txt }}</p>

    <section class="grid gap-4 grid-cols-2 xl:grid-cols-4">
      <KpiTile titulo="Alarmas activas" :valor="activas.length" :decimales="0" :alerta="activas.length > 0" color="#e5484d"
        :nota="activas.length ? 'Requieren revisión en sitio' : 'Todos los detectores en normal'"><template #visual><div class="mt-3 h-9" /></template></KpiTile>
      <KpiTile titulo="Sensores" sin-valor :alerta="!edificio.simuladorOnline" color="#00c99c"
        :nota="segundos === null ? 'Aún no llega ninguna lectura' : `Última lectura hace ${segundos} s`">
        <template #visual>
          <p class="mt-1 text-2xl font-semibold" :class="edificio.simuladorOnline ? 'text-menta' : 'text-alarma'">{{ edificio.simuladorOnline ? 'En línea' : 'Sin señal' }}</p>
        </template>
      </KpiTile>
      <KpiTile titulo="Pisos fuera de rango" :valor="fuera.length" :decimales="0" sufijo="/5" :alerta="fuera.length > 0" color="#f0a030"
        :nota="`Más de ±${TOLERANCIA} °C de su objetivo`"><template #visual><div class="mt-3 h-9" /></template></KpiTile>
      <KpiTile titulo="Registros sin cerrar" :valor="pendientes.length" :decimales="0" :alerta="pendientes.length > 0" color="#0099cc"
        nota="Alarmas guardadas sin atender"><template #visual><div class="mt-3 h-9" /></template></KpiTile>
    </section>

    <section class="grid gap-5 lg:grid-cols-[1fr_380px]">
      <div class="panel overflow-x-auto">
        <h2 class="font-semibold px-4 pt-4 pb-3">Estado por piso</h2>
        <table class="w-full text-sm">
          <thead class="text-left text-grafito border-y border-losa bg-fondo/60">
            <tr><th class="px-4 py-2 font-medium">Piso</th><th class="px-4 py-2 font-medium">Temperatura</th><th class="px-4 py-2 font-medium">Objetivo</th><th class="px-4 py-2 font-medium">Estado</th><th class="px-4 py-2 font-medium">Consumo</th></tr>
          </thead>
          <tbody class="divide-y divide-losa">
            <tr v-for="x in pisos" :key="x.p" :class="x.fuera ? 'bg-alarma/5' : ''">
              <td class="px-4 py-2.5 font-medium">Piso {{ x.p }}</td>
              <td class="px-4 py-2.5 tabular-nums font-medium" :style="{ color: colorTemp(x.t) }">{{ x.t === null ? '—' : `${x.t.toFixed(1)} °C` }}</td>
              <td class="px-4 py-2.5 tabular-nums">{{ objetivo(x.p).toFixed(1) }} °C</td>
              <td class="px-4 py-2.5">
                <span v-if="x.t === null" class="text-grafito">Sin lectura</span>
                <span v-else-if="x.fuera" class="text-alarma font-medium">{{ x.d > 0 ? `${x.d.toFixed(1)} °C arriba` : `${Math.abs(x.d).toFixed(1)} °C abajo` }}: revisar equipo</span>
                <span v-else class="text-menta">En rango</span>
              </td>
              <td class="px-4 py-2.5 tabular-nums text-grafito">{{ x.kwh === null ? '—' : `${x.kwh.toFixed(2)} kWh` }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="panel p-5">
        <h2 class="font-semibold mb-3">Eventos recientes</h2>
        <ol v-if="edificio.eventos.length" class="space-y-2 text-sm max-h-72 overflow-y-auto">
          <li v-for="(e, i) in edificio.eventos.slice(0, 12)" :key="i" class="flex gap-3">
            <time class="text-grafito tabular-nums w-11 shrink-0">{{ hora(e.fecha) }}</time>
            <span :class="e.tipo === 'alarma' ? 'text-alarma' : ''">{{ e.texto }}</span>
          </li>
        </ol>
        <p v-else class="text-sm text-grafito">Sin eventos desde que abriste la sesión.</p>
      </div>
    </section>

    <section class="panel p-5" :class="activas.length ? 'border-alarma ring-1 ring-alarma/30' : ''">
      <h2 class="font-semibold mb-3">Alarmas por revisar</h2>
      <ul v-if="activas.length || registros.length" class="grid gap-3 md:grid-cols-2">
        <li v-for="a in activas" :key="a.clave" class="rounded-md border border-alarma bg-alarma/5 p-4">
          <p class="font-semibold text-alarma">Activa: humo en {{ etiquetaZona(a.clave) }}</p>
          <p class="text-sm text-grafito">Detectada a las {{ new Date(a.inicio).toLocaleTimeString('es-MX', { hour12: false }) }}</p>
          <div class="mt-3 flex gap-2">
            <input v-model="notas[a.clave]" class="input py-1.5" placeholder="Qué se encontró" :aria-label="`Nota para ${a.clave}`" />
            <button class="btn-primary !bg-alarma whitespace-nowrap py-1.5" @click="marcarActiva(a.clave)">Marcar atendida</button>
          </div>
        </li>
        <li v-for="a in registros" :key="a.id" class="rounded-md border border-losa p-4">
          <p class="font-semibold">{{ a.tipo === 'humo' ? 'Humo' : 'Intrusión' }} en piso {{ a.zonas?.piso }}, {{ a.zonas?.nombre }}</p>
          <p class="text-sm text-grafito">Registrada el {{ fmt(a.inicio) }} y sin atender</p>
          <div class="mt-3 flex gap-2">
            <input v-model="notas[a.id]" class="input py-1.5" placeholder="Qué se encontró" :aria-label="`Nota para la alarma ${a.id}`" />
            <button class="btn-ghost whitespace-nowrap py-1.5" @click="marcarRegistro(a)">Cerrar registro</button>
          </div>
        </li>
      </ul>
      <p v-if="pendientes.length > registros.length" class="mt-3 text-sm text-grafito">Mostrando {{ registros.length }} de {{ pendientes.length }} registros sin cerrar. El historial completo está en <RouterLink to="/seguridad" class="text-cian">Alarmas</RouterLink>.</p>
      <p v-if="!activas.length && !pendientes.length" class="text-sm text-grafito">No hay alarmas pendientes.</p>
    </section>
  </div>
</template>
