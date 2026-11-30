<script setup>
import { ref, reactive, watch, onMounted, nextTick } from "vue";
import { useCertChain, formatDate, formatWorkload, parseWorkload, plural } from "../composables/useCertChain";
import { useWallet } from "../composables/useWallet";
import EventManager from "./EventManager.vue";

const { wallet } = useWallet();
const { live, getEventsByOrganizer, createEvent } = useCertChain();

const events = ref([]);
const loading = ref(false);
const creating = ref(false);
const form = reactive({ name: "", date: new Date().toISOString().slice(0, 10), workload: "" });
const formRef = ref(null);

const rules = {
  required: (v) => !!String(v ?? "").trim() || "Obrigatório",
  workload: (v) => {
    try {
      const raw = parseWorkload(v);
      return (raw > 0n && raw <= 100000n) || "Entre 0,01 e 1000 horas";
    } catch (e) {
      return e.message;
    }
  },
};

async function load() {
  if (!wallet.account) return;
  loading.value = true;
  try {
    events.value = await getEventsByOrganizer(wallet.account);
  } finally {
    loading.value = false;
  }
}

async function submit() {
  const { valid } = await formRef.value.validate();
  if (!valid) return;
  creating.value = true;
  try {
    const ok = await createEvent(form.name, form.date, form.workload);
    if (ok) {
      form.name = "";
      form.workload = "";
      await nextTick();
      formRef.value.resetValidation();
    }
  } finally {
    creating.value = false;
  }
}

onMounted(load);
watch(() => [live.version, wallet.account], load);
</script>

<template>
  <div>
    <v-card class="mb-6">
      <v-card-title class="d-flex align-center"><v-icon class="mr-2" color="primary">mdi-calendar-plus</v-icon>Novo evento</v-card-title>
      <v-card-subtitle>A factory implanta um contrato novo para cada evento. Você será o organizador.</v-card-subtitle>
      <v-card-text class="pt-4">
        <v-form ref="formRef" @submit.prevent="submit">
          <v-row dense>
            <v-col cols="12" md="6">
              <v-text-field v-model="form.name" label="Nome do evento" placeholder="Ex.: Semana de Blockchain" :rules="[rules.required]" />
            </v-col>
            <v-col cols="6" md="3">
              <v-text-field v-model="form.date" type="date" label="Data" :rules="[rules.required]" />
            </v-col>
            <v-col cols="6" md="3">
              <v-text-field
                v-model="form.workload"
                label="Carga horária (h)"
                placeholder="Ex.: 4 ou 1,5"
                suffix="h"
                :rules="[rules.required, rules.workload]"
                :hint="`Até ${live.decimals} casas decimais`"
              />
            </v-col>
          </v-row>
          <v-btn type="submit" color="primary" :loading="creating" prepend-icon="mdi-plus">Criar evento</v-btn>
        </v-form>
      </v-card-text>
    </v-card>

    <div class="d-flex align-center mb-3">
      <span class="text-h6">Meus eventos</span>
      <v-spacer />
      <v-progress-circular v-if="loading" indeterminate size="20" width="2" color="primary" />
    </div>

    <v-expansion-panels v-if="events.length" variant="accordion">
      <v-expansion-panel v-for="ev in events" :key="ev.address">
        <v-expansion-panel-title>
          <div class="d-flex flex-wrap align-center ga-2 w-100">
            <span class="font-weight-medium mr-2">{{ ev.name }}</span>
            <v-chip size="small" variant="tonal" prepend-icon="mdi-calendar">{{ formatDate(ev.date) }}</v-chip>
            <v-chip size="small" variant="tonal" prepend-icon="mdi-clock-outline">{{ formatWorkload(ev.workload) }}</v-chip>
            <v-chip size="small" :color="ev.finished ? 'info' : 'secondary'" variant="tonal">{{ ev.finished ? "Encerrado" : "Aberto" }}</v-chip>
            <v-spacer />
            <span class="text-caption text-medium-emphasis mr-3">{{ plural(ev.attendees, "presente", "presentes") }} · {{ plural(ev.certificates, "certificado", "certificados") }}</span>
          </div>
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <EventManager :event="ev" />
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
    <v-card v-else-if="!loading" class="pa-6 text-center text-medium-emphasis">
      <v-icon size="40" class="mb-2">mdi-calendar-blank-outline</v-icon>
      <div>Você ainda não criou nenhum evento.</div>
    </v-card>
  </div>
</template>
