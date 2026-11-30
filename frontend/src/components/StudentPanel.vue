<script setup>
import { ref, watch, onMounted } from "vue";
import { useCertChain, formatWorkload } from "../composables/useCertChain";
import { useWallet } from "../composables/useWallet";
import CertificateCard from "./CertificateCard.vue";

const { wallet } = useWallet();
const { live, getCertificatesOf } = useCertChain();

const certificates = ref([]);
const total = ref(0n);
const loading = ref(false);

async function load() {
  if (!wallet.account) return;
  loading.value = true;
  try {
    ({ certificates: certificates.value, total: total.value } = await getCertificatesOf(wallet.account));
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(() => [live.version, wallet.account], load);
</script>

<template>
  <div>
    <v-row class="mb-2">
      <v-col cols="6">
        <v-card class="pa-4">
          <div class="text-caption text-medium-emphasis">Certificados válidos</div>
          <div class="text-h4 font-weight-bold text-primary">{{ certificates.length }}</div>
        </v-card>
      </v-col>
      <v-col cols="6">
        <v-card class="pa-4">
          <div class="text-caption text-medium-emphasis">Carga horária total</div>
          <div class="text-h4 font-weight-bold text-secondary">{{ formatWorkload(total) }}</div>
        </v-card>
      </v-col>
    </v-row>

    <v-alert type="info" variant="tonal" density="compact" class="mb-4" icon="mdi-bell-ring-outline">
      Esta página escuta os eventos dos contratos: quando um organizador emitir um certificado para você, ele aparece aqui na hora.
    </v-alert>

    <v-progress-linear v-if="loading" indeterminate color="primary" class="mb-3" />
    <v-row v-if="certificates.length">
      <v-col v-for="c in certificates" :key="c.address" cols="12" md="6">
        <CertificateCard :cert="c" :student="wallet.account" />
      </v-col>
    </v-row>
    <v-card v-else-if="!loading" class="pa-6 text-center text-medium-emphasis">
      <v-icon size="40" class="mb-2">mdi-certificate-outline</v-icon>
      <div>Você ainda não tem certificados nesta carteira.</div>
    </v-card>
  </div>
</template>
