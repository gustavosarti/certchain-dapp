<script setup>
import { ref, onMounted, watch } from "vue";
import { ethers } from "ethers";
import { useCertChain, formatWorkload, formatDate, errorMessage, short } from "../composables/useCertChain";
import CertificateCard from "./CertificateCard.vue";

const { live, getCertificatesOf, getAllEvents } = useCertChain();

const address = ref("");
const result = ref(null);
const checked = ref("");
const error = ref("");
const loading = ref(false);
const events = ref([]);

async function verify() {
  error.value = "";
  result.value = null;
  const addr = address.value.trim();
  if (!ethers.isAddress(addr)) {
    error.value = "Informe um endereço Ethereum válido (0x...).";
    return;
  }
  loading.value = true;
  try {
    checked.value = ethers.getAddress(addr);
    result.value = await getCertificatesOf(checked.value);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}

async function loadEvents() {
  try {
    events.value = await getAllEvents();
  } catch {
    events.value = [];
  }
}

onMounted(loadEvents);
watch(
  () => live.version,
  () => {
    loadEvents();
    if (checked.value) verify();
  }
);
</script>

<template>
  <div>
    <v-card class="mb-6">
      <v-card-title class="d-flex align-center"><v-icon class="mr-2" color="primary">mdi-shield-search</v-icon>Verificar certificados</v-card-title>
      <v-card-subtitle>Consulta pública, sem precisar de carteira. Os dados vêm direto dos contratos na blockchain.</v-card-subtitle>
      <v-card-text class="pt-4">
        <v-form @submit.prevent="verify">
          <div class="d-flex ga-2 flex-wrap">
            <v-text-field
              v-model="address"
              label="Endereço do aluno"
              placeholder="0x..."
              prepend-inner-icon="mdi-wallet-outline"
              :error-messages="error"
              class="flex-grow-1"
            />
            <v-btn type="submit" color="primary" size="large" :loading="loading" class="mt-1">Verificar</v-btn>
          </div>
        </v-form>
      </v-card-text>
    </v-card>

    <template v-if="result">
      <v-alert
        :type="result.certificates.length ? 'success' : 'warning'"
        variant="tonal"
        class="mb-4"
        :title="result.certificates.length ? `${result.certificates.length} certificado(s) válido(s)` : 'Nenhum certificado válido'"
      >
        Endereço <code>{{ short(checked) }}</code> · carga horária total: <strong>{{ formatWorkload(result.total) }}</strong>
      </v-alert>
      <v-row>
        <v-col v-for="c in result.certificates" :key="c.address" cols="12" md="6">
          <CertificateCard :cert="c" :student="checked" />
        </v-col>
      </v-row>
    </template>

    <div class="text-h6 mt-6 mb-3">Eventos cadastrados ({{ events.length }})</div>
    <v-card v-if="events.length">
      <v-table density="compact">
        <thead>
          <tr>
            <th>Evento</th>
            <th>Data</th>
            <th>Carga horária</th>
            <th>Presentes</th>
            <th>Certificados</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="ev in events" :key="ev.address">
            <td>{{ ev.name }}</td>
            <td>{{ formatDate(ev.date) }}</td>
            <td>{{ formatWorkload(ev.workload) }}</td>
            <td>{{ ev.attendees }}</td>
            <td>{{ ev.certificates }}</td>
          </tr>
        </tbody>
      </v-table>
    </v-card>
    <div v-else class="text-body-2 text-medium-emphasis">Nenhum evento cadastrado ainda.</div>
  </div>
</template>
