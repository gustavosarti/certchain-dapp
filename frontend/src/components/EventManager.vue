<script setup>
import { ref, watch, onMounted } from "vue";
import { ethers } from "ethers";
import { useCertChain, short } from "../composables/useCertChain";
import { EXPLORER } from "../composables/useWallet";

const props = defineProps({ event: { type: Object, required: true } });

const { live, getAttendeesWithStatus, registerAttendance, finishEvent, issueCertificate, issueAllCertificates, revokeCertificate } =
  useCertChain();

const attendees = ref([]);
const loading = ref(false);
const busy = ref(false);
const addressesText = ref("");
const addressesError = ref("");
const revokeDialog = ref(false);
const revokeTarget = ref(null);
const revokeReason = ref("");

async function load() {
  loading.value = true;
  try {
    attendees.value = await getAttendeesWithStatus(props.event.address);
  } finally {
    loading.value = false;
  }
}

async function run(action) {
  busy.value = true;
  try {
    await action();
  } finally {
    busy.value = false;
  }
}

function submitAttendance() {
  addressesError.value = "";
  const list = [...new Set(addressesText.value.split(/[\s,;]+/).filter(Boolean))];
  const invalid = list.filter((a) => !ethers.isAddress(a));
  if (!list.length) return (addressesError.value = "Cole pelo menos um endereço.");
  if (invalid.length) return (addressesError.value = `Endereço inválido: ${invalid[0]}`);
  run(async () => {
    const ok = await registerAttendance(props.event.address, list.map((a) => ethers.getAddress(a)));
    if (ok) addressesText.value = "";
  });
}

function openRevoke(student) {
  revokeTarget.value = student;
  revokeReason.value = "";
  revokeDialog.value = true;
}

function confirmRevoke() {
  revokeDialog.value = false;
  run(() => revokeCertificate(props.event.address, revokeTarget.value, revokeReason.value.trim() || "Sem motivo informado"));
}

const pending = () => attendees.value.filter((a) => !a.certified).length;

onMounted(load);
watch(() => live.version, load);
</script>

<template>
  <div>
    <div class="text-caption text-medium-emphasis mb-4">
      Contrato do evento:
      <a v-if="EXPLORER" :href="`${EXPLORER}/address/${event.address}`" target="_blank" rel="noopener">{{ event.address }}</a>
      <code v-else>{{ event.address }}</code>
    </div>

    <!-- Presenças: só enquanto o evento está aberto -->
    <template v-if="!event.finished">
      <v-textarea
        v-model="addressesText"
        label="Endereços dos participantes presentes"
        placeholder="0x... (um por linha ou separados por vírgula)"
        rows="3"
        auto-grow
        :error-messages="addressesError"
        prepend-inner-icon="mdi-account-multiple-plus"
      />
      <div class="d-flex flex-wrap ga-2 mb-5">
        <v-btn color="secondary" :loading="busy" prepend-icon="mdi-account-check" @click="submitAttendance">Registrar presença</v-btn>
        <v-spacer />
        <v-btn variant="outlined" color="info" :disabled="busy" prepend-icon="mdi-flag-checkered" @click="run(() => finishEvent(event.address))">
          Encerrar evento
        </v-btn>
      </div>
    </template>
    <v-alert v-else type="info" variant="tonal" density="compact" class="mb-4">
      Evento encerrado: as presenças estão fechadas e os certificados já podem ser emitidos.
    </v-alert>

    <div class="d-flex align-center mb-2">
      <span class="text-subtitle-2">Participantes ({{ attendees.length }})</span>
      <v-spacer />
      <v-btn
        v-if="event.finished && pending() > 0"
        color="success"
        size="small"
        :loading="busy"
        prepend-icon="mdi-certificate"
        @click="run(() => issueAllCertificates(event.address))"
      >
        Emitir para todos ({{ pending() }})
      </v-btn>
    </div>

    <v-progress-linear v-if="loading" indeterminate color="primary" class="mb-2" />
    <v-table v-if="attendees.length" density="compact">
      <thead>
        <tr>
          <th>Endereço</th>
          <th>Situação</th>
          <th class="text-right">Ações</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="a in attendees" :key="a.student">
          <td><code :title="a.student">{{ short(a.student) }}</code></td>
          <td>
            <v-chip v-if="a.revoked" size="small" color="error" variant="tonal">Revogado</v-chip>
            <v-chip v-else-if="a.certified" size="small" color="success" variant="tonal">Certificado emitido</v-chip>
            <v-chip v-else size="small" variant="tonal">Presente</v-chip>
          </td>
          <td class="text-right">
            <v-btn
              v-if="event.finished && !a.certified"
              size="small"
              variant="text"
              color="success"
              :disabled="busy"
              @click="run(() => issueCertificate(event.address, a.student))"
            >Emitir</v-btn>
            <v-btn
              v-if="a.certified && !a.revoked"
              size="small"
              variant="text"
              color="error"
              :disabled="busy"
              @click="openRevoke(a.student)"
            >Revogar</v-btn>
          </td>
        </tr>
      </tbody>
    </v-table>
    <div v-else-if="!loading" class="text-body-2 text-medium-emphasis">Nenhuma presença registrada ainda.</div>

    <v-dialog v-model="revokeDialog" max-width="460">
      <v-card>
        <v-card-title>Revogar certificado</v-card-title>
        <v-card-text>
          <p class="text-body-2 mb-4">
            A revogação é feita pela <strong>EventFactory</strong>, que chama <code>revoke()</code> no contrato deste evento.
            Participante: <code>{{ short(revokeTarget) }}</code>
          </p>
          <v-text-field v-model="revokeReason" label="Motivo" placeholder="Ex.: emitido por engano" autofocus />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="revokeDialog = false">Cancelar</v-btn>
          <v-btn color="error" variant="flat" @click="confirmRevoke">Revogar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
code { font-size: 0.8rem; word-break: break-all; }
</style>
