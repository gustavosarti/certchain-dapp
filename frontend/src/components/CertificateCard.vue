<script setup>
import { formatDate, formatWorkload, short } from "../composables/useCertChain";
import { EXPLORER } from "../composables/useWallet";

defineProps({ cert: { type: Object, required: true }, student: { type: String, default: "" } });
</script>

<template>
  <v-card class="cert">
    <div class="cert-band" />
    <v-card-text class="pa-5">
      <div class="d-flex align-center mb-3">
        <v-icon color="primary" size="28" class="mr-2">mdi-certificate</v-icon>
        <span class="text-overline text-primary">Certificado de participação</span>
        <v-spacer />
        <v-chip color="success" size="small" variant="tonal" prepend-icon="mdi-check-decagram">Válido</v-chip>
      </div>
      <div class="text-h6 font-weight-bold mb-1">{{ cert.name }}</div>
      <div class="text-body-2 text-medium-emphasis mb-4">
        Realizado em {{ formatDate(cert.date) }} · carga horária de <strong>{{ formatWorkload(cert.workload) }}</strong>
      </div>
      <div class="text-caption text-medium-emphasis">
        <div v-if="student">Participante: <code>{{ student }}</code></div>
        <div>Organizador: <code>{{ short(cert.organizer) }}</code></div>
        <div>
          Contrato do evento:
          <a v-if="EXPLORER" :href="`${EXPLORER}/address/${cert.address}`" target="_blank" rel="noopener">{{ short(cert.address) }}</a>
          <code v-else>{{ short(cert.address) }}</code>
        </div>
      </div>
    </v-card-text>
  </v-card>
</template>

<style scoped>
.cert { overflow: hidden; }
.cert-band { height: 6px; background: linear-gradient(90deg, rgb(var(--v-theme-primary)), rgb(var(--v-theme-secondary))); }
code { font-size: 0.75rem; word-break: break-all; }
</style>
