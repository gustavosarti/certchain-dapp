<script setup>
import { useNotify } from "../composables/useNotify";
import { useCertChain } from "../composables/useCertChain";
import { EXPLORER } from "../composables/useWallet";

const { ui } = useNotify();
const { live } = useCertChain();
const hora = (d) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
</script>

<template>
  <v-card>
    <v-card-title class="d-flex align-center">
      <v-icon class="mr-2" color="primary">mdi-pulse</v-icon>
      Atividade na blockchain
      <v-spacer />
      <v-chip v-if="live.listening" size="small" color="success" variant="tonal">
        <span class="dot mr-2" /> ao vivo
      </v-chip>
    </v-card-title>
    <v-card-subtitle>Eventos emitidos pelos contratos</v-card-subtitle>
    <v-divider class="mt-3" />
    <v-list v-if="ui.activity.length" density="compact" lines="two" class="feed">
      <v-list-item v-for="a in ui.activity" :key="a.id">
        <template #prepend>
          <v-avatar :color="a.color" variant="tonal" size="34"><v-icon size="18">{{ a.icon }}</v-icon></v-avatar>
        </template>
        <v-list-item-title class="text-body-2 font-weight-medium">
          {{ a.title }}
          <v-chip v-if="a.live" size="x-small" color="success" class="ml-1">novo</v-chip>
        </v-list-item-title>
        <v-list-item-subtitle>{{ a.detail }}</v-list-item-subtitle>
        <template #append>
          <a v-if="EXPLORER && a.txHash" :href="`${EXPLORER}/tx/${a.txHash}`" target="_blank" rel="noopener" class="text-caption">tx</a>
          <span v-else-if="a.live" class="text-caption text-medium-emphasis">{{ hora(a.time) }}</span>
        </template>
      </v-list-item>
    </v-list>
    <v-card-text v-else class="text-medium-emphasis text-body-2">
      Nenhum evento ainda. Crie um evento ou registre presenças para ver a atividade aqui em tempo real.
    </v-card-text>
  </v-card>
</template>

<style scoped>
.feed { max-height: 560px; overflow-y: auto; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: rgb(var(--v-theme-success)); animation: pulse 1.4s infinite; display: inline-block; }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.25; } }
</style>
