<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { CalendarDays, LayoutDashboard, UserPlus, Users, TrendingUp, Wallet, PackageX } from '@lucide/vue';
import { useDashboard } from '@/composables/useDashboard';
import { fetchAppointmentsBetween } from '@/composables/useAppointments';
import { useLoadState } from '@/composables/useRequestState';
import { usePackages } from '@/composables/usePackages';
import { useServices } from '@/composables/useServices';
import { useClientOptions } from '@/composables/useClientOptions';
import { toDateOnly } from '@/lib/datetime';
import { formatCurrency } from '@/lib/currency';
import { APPOINTMENT_MODALITY_LABEL } from '@/constants/appointmentModality';
import type { Appointment } from '@/types/appointment';
import AppointmentKanban from '@/components/dashboard/AppointmentKanban.vue';
import AppointmentModal from '@/components/dashboard/AppointmentModal.vue';
import Button from '@/components/ui/Button.vue';
import MetricCard from '@/components/dashboard/MetricCard.vue';
import Skeleton from '@/components/ui/Skeleton.vue';
import ModuleBanner from '@/components/layout/ModuleBanner.vue';

const { metrics, showLoading, error, load } = useDashboard();
const appointments = ref<Appointment[]>([]);
const { showLoading: appointmentsShowLoading, error: appointmentsError, run: runAppointments } = useLoadState();
const { services, load: loadServices } = useServices();
const { packages, showLoading: packagesShowLoading, error: packagesError, load: loadPackages } = usePackages();
const { clientName, load: loadClients } = useClientOptions();

const serviceName = computed(() => {
  const map = new Map(services.value.map((s) => [s.id, s.name]));
  return (id: number) => map.get(id) ?? String(id);
});
function appointmentDetail(appt: Appointment) {
  if (appt.service) return serviceName.value(appt.service);
  return appt.modality ? APPOINTMENT_MODALITY_LABEL[appt.modality] : 'Sem detalhes';
}

const now = new Date();
const weekStart = ref(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)));

const loadedWeek = ref<Date | null>(null);
function loadAppointments() {
  const from = weekStart.value;
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6);
  runAppointments(
    () => fetchAppointmentsBetween(toDateOnly(from), toDateOnly(to)),
    (data) => { appointments.value = data; loadedWeek.value = from; },
    'Não foi possível carregar os atendimentos.',
  );
}
watch(weekStart, loadAppointments);
const weekPending = computed(() => loadedWeek.value !== weekStart.value || appointmentsError.value !== null);
const selected = ref<Appointment | null>(null);

const lowPackages = computed(() =>
  packages.value.filter((p) => p.status === 'ACTIVE' && p.remainingSessions <= 1),
);

onMounted(() => {
  load();
  loadClients();
  loadAppointments();
  loadServices();
  loadPackages({ perPage: 100 });
});
</script>

<template>
  <div>
    <ModuleBanner
      :icon="LayoutDashboard"
      title="Dashboard"
      subtitle="Visão geral do dia: leads novos e agendamentos."
    />

    <div class="mt-4 flex flex-wrap gap-2">
      <RouterLink to="/clientes?new=1"><Button size="sm" variant="secondary">+ Cliente</Button></RouterLink>
      <RouterLink to="/agenda?new=1"><Button size="sm" variant="secondary">+ Agendamento</Button></RouterLink>
      <RouterLink to="/financeiro?new=1"><Button size="sm" variant="secondary">+ Pagamento</Button></RouterLink>
    </div>

    <p v-if="error" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">
      {{ error }}
    </p>

    <!-- Esqueleto e erro só tomam a tela na primeira carga: recarregar não pode desmontar o modal aberto. -->
    <div v-if="showLoading && !metrics" class="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4" aria-busy="true">
      <Skeleton v-for="n in 4" :key="n" variant="card" />
    </div>

    <template v-if="metrics">
      <div class="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard label="Leads novos" :value="metrics.newLeads" :icon="UserPlus" to="/leads" />
        <MetricCard label="Clientes ativos" :value="metrics.activeClients" :icon="Users" to="/clientes" />
        <MetricCard label="Agendamentos hoje" :value="metrics.appointmentsToday" :icon="CalendarDays" to="/agenda" />
        <MetricCard label="Sessões este mês" :value="metrics.sessionsThisMonth" :icon="TrendingUp" to="/agenda" />
      </div>

      <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetricCard
          label="Pagamentos pendentes"
          :value="`${metrics.pendingPayments.count} · ${formatCurrency(metrics.pendingPayments.total)}`"
          :icon="Wallet"
          to="/financeiro"
        />
        <MetricCard
          label="Recebido este mês"
          :value="formatCurrency(metrics.monthlySummary.receivedTotal)"
          :icon="Wallet"
          to="/financeiro"
        />
      </div>

      <div v-if="packagesError" role="alert" class="mt-6 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">
        {{ packagesError }}
      </div>
      <div v-else-if="packagesShowLoading" class="mt-6"><Skeleton variant="card" /></div>
      <div v-else-if="lowPackages.length > 0" class="mt-6 rounded-lg border border-warning bg-warning-bg p-4">
        <h2 class="mb-2 font-display text-h6 text-text">Pacotes precisando de atenção</h2>
        <ul class="space-y-2">
          <li v-for="pkg in lowPackages" :key="pkg.id" class="flex items-center justify-between gap-3 text-body-sm">
            <span class="flex items-center gap-2 text-text">
              <PackageX :size="16" aria-hidden="true" />
              {{ pkg.name }} — {{ clientName(pkg.client) }}
              ({{ pkg.remainingSessions === 0 ? 'sem sessões' : '1 sessão restante' }})
            </span>
            <RouterLink :to="`/clientes/${pkg.client}`" class="shrink-0 text-primary-700 hover:underline">Ver cliente</RouterLink>
          </li>
        </ul>
      </div>

      <div class="mt-6" :aria-busy="appointmentsShowLoading">
        <p v-if="appointmentsError" role="alert" class="mb-2 text-body-sm text-error">{{ appointmentsError }}</p>
        <AppointmentKanban v-model:week-start="weekStart" :appointments="appointments" :client-name="clientName" :detail-of="appointmentDetail" :pending="weekPending" @select="selected = $event" />
      </div>
      <AppointmentModal
        v-if="selected"
        :appointment="selected"
        :client-name="clientName(selected.client)"
        :detail="appointmentDetail(selected)"
        @close="selected = null"
        @changed="loadAppointments(); load()"
      />
    </template>
  </div>
</template>
