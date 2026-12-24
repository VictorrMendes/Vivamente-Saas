<script setup lang="ts">
import { APPOINTMENT_STATUS_LABEL } from '@/constants/appointmentStatus';
import type { AppointmentStatus } from '@/types/appointment';
import type { Client } from '@/types/client';
import type { Service } from '@/types/service';

defineProps<{ clients: Client[]; services: Service[] }>();
const status = defineModel<AppointmentStatus | ''>('status', { required: true });
const client = defineModel<number | ''>('client', { required: true });
const service = defineModel<number | ''>('service', { required: true });

const selectClass = 'h-10 rounded-md border border-border bg-transparent px-3 text-body-sm text-text focus-visible:border-primary-600';
</script>

<template>
  <div class="flex flex-wrap gap-3">
    <div>
      <label for="filter-status" class="sr-only">Status</label>
      <select id="filter-status" v-model="status" :class="selectClass">
        <option value="">Todos os status</option>
        <option v-for="(label, value) in APPOINTMENT_STATUS_LABEL" :key="value" :value="value">{{ label }}</option>
      </select>
    </div>
    <div>
      <label for="filter-client" class="sr-only">Cliente</label>
      <select id="filter-client" v-model="client" :class="selectClass">
        <option value="">Todos os clientes</option>
        <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
    </div>
    <div>
      <label for="filter-service" class="sr-only">Serviço</label>
      <select id="filter-service" v-model="service" :class="selectClass">
        <option value="">Todos os serviços</option>
        <option v-for="s in services" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
    </div>
  </div>
</template>
