<script setup>
// Inicio del inquilino: solo su piso, solo consulta
import { ref, computed, onMounted } from 'vue'
import { supabase } from '../lib/supabase'
import { edificio, etiquetaZona } from '../lib/mqtt'
import { useAuth } from '../stores/auth'
import { colorTemp } from '../lib/formato'
import TrendChart from '../components/TrendChart.vue'

const auth = useAuth()
const piso = computed(() => auth.perfil?.piso ?? null)
const zonas = ref([])
const objetivoGuardado = ref(null)
const consumoHoy = ref(null)

async function cargar() {
  if (!piso.value) return
  const inicio = new Date(); inicio.setHours(0, 0, 0, 0)
  const [z, c, r] = await Promise.all([
    supabase.from('zonas').select('id, nombre, clave').eq('piso', piso.value).order('clave'),
    supabase.from('hvac_config').select('objetivo').eq('piso', piso.value).maybeSingle(),
    supabase.rpc('consumo_resumen', { desde: inicio.toISOString() }),
  ])
  zonas.value = z.data ?? []
  objetivoGuardado.value = c.data ? Number(c.data.objetivo) : null
  const fila = (r.data ?? []).find((x) => x.piso === piso.value)
  consumoHoy.value = fila ? Number(fila.total) : null
}
onMounted(cargar)

const temp = computed(() => (edificio.temp[piso.value] !== undefined ? Number(edificio.temp[piso.value]) : null))
const objetivo = computed(() => Number(edificio.objetivo[piso.value] ?? objetivoGuardado.value ?? 23))
const confort = computed(() => {
  if (temp.value === null) return 'Sin lectura en este momento'
  const d = temp.value - objetivo.value
  if (Math.abs(d) <= 1) return 'Temperatura cómoda'
  return d > 0 ? 'Un poco más cálido que lo programado' : 'Un poco más fresco que lo programado'
})
const encendidas = computed(() => zonas.value.filter((z) => edificio.luces[z.clave] === 'on').length)
const humoAqui = computed(() => zonas.value.filter((z) => edificio.humo[z.clave]))
const humoOtro = computed(() => Object.keys(edificio.humo).filter((c) => !zonas.value.some((z) => z.clave === c)))

// Gráfica: en vivo si hay lecturas, si no las últimas 24 h guardadas
const fuente = computed(() => (edificio.historia.horas.length > 1 ? edificio.historia : edificio.historial24))
const series = computed(() => [{ nombre: `Piso ${piso.value}`, datos: fuente.value.temp[piso.value] ?? [], color: '#0099cc', relleno: true }])
</script>

<template>
  <div class="space-y-5 max-w-5xl">
    <section v-if="!piso" class="panel p-6">
      <h2 class="font-semibold text-lg">Todavía no tienes un piso asignado</h2>
      <p class="text-grafito mt-1">Pide al administrador del edificio que te asigne tu piso en Usuarios y roles. Después vuelve a iniciar sesión.</p>
    </section>

    <template v-else>
      <section v-if="humoAqui.length" class="panel p-6 border-alarma bg-alarma/5 ring-2 ring-alarma/40" role="alert">
        <h2 class="font-semibold text-xl text-alarma">Alarma de humo en tu piso</h2>
        <p class="mt-1">Se detectó humo en {{ humoAqui.map((z) => z.nombre).join(', ') }}. Sal por las escaleras de emergencia, no uses el elevador y espera indicaciones en el punto de reunión.</p>
      </section>
      <section v-else-if="humoOtro.length" class="panel p-5 border-calor" role="status">
        <p><span class="font-semibold">Alarma en otro piso</span> ({{ humoOtro.map(etiquetaZona).join(', ') }}). Mantente atento a las indicaciones del personal del edificio.</p>
      </section>

      <section class="grid gap-4 md:grid-cols-3">
        <div class="panel p-5">
          <p class="text-sm text-grafito">Temperatura en el piso {{ piso }}</p>
          <p class="mt-1 text-5xl font-semibold tabular-nums [font-stretch:85%]" :style="{ color: colorTemp(temp) }">
            {{ temp === null ? '—' : temp.toFixed(1) }}<span class="text-2xl text-grafito">°C</span>
          </p>
          <p class="text-sm mt-1">{{ confort }}</p>
          <p class="text-xs text-grafito mt-2">Programada a {{ objetivo.toFixed(1) }} °C por la administración</p>
        </div>
        <div class="panel p-5">
          <p class="text-sm text-grafito">Iluminación</p>
          <p class="mt-1 text-5xl font-semibold tabular-nums">{{ encendidas }}<span class="text-2xl text-grafito">/{{ zonas.length }}</span></p>
          <p class="text-sm mt-1">zonas encendidas</p>
        </div>
        <div class="panel p-5">
          <p class="text-sm text-grafito">Consumo eléctrico de hoy</p>
          <p class="mt-1 text-5xl font-semibold tabular-nums">{{ consumoHoy === null ? '—' : consumoHoy.toFixed(0) }}<span class="text-2xl text-grafito"> kWh</span></p>
          <p class="text-sm mt-1">{{ edificio.energia[piso] ? `Ahora: ${Number(edificio.energia[piso]).toFixed(2)} kWh por lectura` : 'Desde las 0:00' }}</p>
        </div>
      </section>

      <section class="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div class="panel p-5">
          <div class="flex items-baseline justify-between mb-3">
            <h2 class="font-semibold">Temperatura de tu piso</h2>
            <span class="text-xs text-grafito">{{ edificio.historia.horas.length > 1 ? 'En vivo, últimos 10 min' : 'Últimas 24 h' }}</span>
          </div>
          <TrendChart v-if="fuente.horas.length > 1" :etiquetas="fuente.horas" :series="series" unidad="°C" :alto="240" />
          <p v-else class="h-[240px] grid place-items-center text-sm text-grafito">Aún no hay lecturas de tu piso.</p>
        </div>
        <div class="panel p-5">
          <h2 class="font-semibold mb-3">Zonas del piso</h2>
          <ul class="space-y-2.5">
            <li v-for="z in zonas" :key="z.id" class="flex items-center gap-3">
              <span class="h-2.5 w-2.5 rounded-full" :class="edificio.humo[z.clave] ? 'bg-alarma pulso' : edificio.luces[z.clave] === 'on' ? 'bg-menta' : 'bg-losa'" />
              <span class="flex-1">{{ z.nombre }}</span>
              <span class="text-sm" :class="edificio.humo[z.clave] ? 'text-alarma font-medium' : 'text-grafito'">
                {{ edificio.humo[z.clave] ? 'Alarma' : edificio.luces[z.clave] === 'on' ? 'Luz encendida' : 'Luz apagada' }}
              </span>
            </li>
          </ul>
          <p class="text-xs text-grafito mt-4">Para cambiar la temperatura o la iluminación, contacta a la administración del edificio.</p>
        </div>
      </section>
    </template>
  </div>
</template>
