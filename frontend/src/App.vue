<script setup>
import { ref, watch, onMounted } from "vue";
import { useWallet, TARGET_CHAIN_ID, TARGET_NETWORK } from "./composables/useWallet";
import { useCertChain, isDeployed, short, FACTORY_ADDRESS } from "./composables/useCertChain";
import { useNotify } from "./composables/useNotify";
import { EXPLORER } from "./composables/useWallet";
import OrganizerPanel from "./components/OrganizerPanel.vue";
import StudentPanel from "./components/StudentPanel.vue";
import VerifyPanel from "./components/VerifyPanel.vue";
import ActivityFeed from "./components/ActivityFeed.vue";

const { wallet, hasMetaMask, wrongNetwork, connect, restore, switchNetwork } = useWallet();
const { loadDecimals, loadHistory, startListening } = useCertChain();
const { ui } = useNotify();

const tab = ref("verify");
const deployed = isDeployed();

async function boot() {
  if (!deployed) return;
  await loadDecimals();
  loadHistory().catch(() => {});
  if (wallet.account && !wrongNetwork.value) startListening();
}

onMounted(async () => {
  try {
    await restore();
  } catch {
    /* sem carteira */
  }
  if (wallet.account) tab.value = "student";
  await boot();
});

watch(
  () => [wallet.account, wallet.chainId],
  () => {
    if (wallet.account && !wrongNetwork.value && deployed) startListening();
  }
);

async function onConnect() {
  await connect();
  if (wallet.account && tab.value === "verify") tab.value = "student";
}
</script>

<template>
  <v-app>
    <v-app-bar color="primary" flat density="comfortable">
      <template #prepend>
        <v-icon size="30" class="ml-2">mdi-certificate</v-icon>
      </template>
      <v-app-bar-title>
        <span class="font-weight-bold">CertChain</span>
        <span class="text-caption ml-3 d-none d-sm-inline opacity-80">certificados acadêmicos na blockchain</span>
      </v-app-bar-title>
      <template #append>
        <v-chip class="mr-2 d-none d-md-flex" variant="outlined" size="small" prepend-icon="mdi-lan">{{ TARGET_NETWORK.chainName }}</v-chip>
        <v-chip v-if="wallet.account" class="mr-2" variant="flat" color="white" prepend-icon="mdi-wallet">
          {{ short(wallet.account) }}
        </v-chip>
        <v-btn
          v-else
          variant="flat"
          color="white"
          class="mr-2 text-primary"
          :loading="wallet.connecting"
          prepend-icon="mdi-wallet-plus"
          @click="onConnect"
        >Conectar carteira</v-btn>
      </template>
    </v-app-bar>

    <v-main>
      <v-container class="py-6" style="max-width: 1280px">
        <v-alert v-if="!deployed" type="warning" variant="tonal" class="mb-4" title="Contrato ainda não publicado">
          Rode <code>npm run deploy:sepolia</code> (ou <code>npm run deploy:local</code>) na raiz do projeto para gerar
          <code>frontend/src/contracts/config.json</code>.
        </v-alert>
        <v-alert v-if="wallet.error" type="error" variant="tonal" class="mb-4" closable @click:close="wallet.error = ''">
          {{ wallet.error }}
          <template v-if="!hasMetaMask">
            <a href="https://metamask.io/download/" target="_blank" rel="noopener">Baixar MetaMask</a>
          </template>
        </v-alert>
        <v-alert v-if="wrongNetwork" type="warning" variant="tonal" class="mb-4">
          Sua carteira está em outra rede. A CertChain funciona na {{ TARGET_NETWORK.chainName }} (chainId {{ TARGET_CHAIN_ID }}).
          <template #append>
            <v-btn size="small" color="warning" @click="switchNetwork">Trocar rede</v-btn>
          </template>
        </v-alert>

        <v-row>
          <v-col cols="12" lg="8">
            <v-tabs v-model="tab" color="primary" class="mb-5" show-arrows>
              <v-tab value="organizer" prepend-icon="mdi-calendar-account">Organizar eventos</v-tab>
              <v-tab value="student" prepend-icon="mdi-school">Meus certificados</v-tab>
              <v-tab value="verify" prepend-icon="mdi-shield-search">Verificar</v-tab>
            </v-tabs>

            <v-window v-model="tab">
              <v-window-item value="organizer">
                <OrganizerPanel v-if="wallet.account && !wrongNetwork && deployed" />
                <v-card v-else class="pa-8 text-center">
                  <v-icon size="44" color="primary" class="mb-3">mdi-wallet-outline</v-icon>
                  <div class="text-h6 mb-1">Conecte sua carteira</div>
                  <div class="text-body-2 text-medium-emphasis mb-4">Para criar eventos e emitir certificados, conecte o MetaMask na rede {{ TARGET_NETWORK.chainName }}.</div>
                  <v-btn color="primary" :loading="wallet.connecting" @click="onConnect">Conectar carteira</v-btn>
                </v-card>
              </v-window-item>
              <v-window-item value="student">
                <StudentPanel v-if="wallet.account && !wrongNetwork && deployed" />
                <v-card v-else class="pa-8 text-center">
                  <v-icon size="44" color="primary" class="mb-3">mdi-school-outline</v-icon>
                  <div class="text-h6 mb-1">Conecte sua carteira</div>
                  <div class="text-body-2 text-medium-emphasis mb-4">Veja os certificados emitidos para o seu endereço e receba avisos em tempo real.</div>
                  <v-btn color="primary" :loading="wallet.connecting" @click="onConnect">Conectar carteira</v-btn>
                </v-card>
              </v-window-item>
              <v-window-item value="verify">
                <VerifyPanel v-if="deployed" />
              </v-window-item>
            </v-window>
          </v-col>

          <v-col cols="12" lg="4">
            <ActivityFeed />
            <v-card v-if="deployed" class="mt-4 pa-4 text-caption text-medium-emphasis">
              <div class="font-weight-medium mb-1">Contrato principal (EventFactory)</div>
              <a v-if="EXPLORER" :href="`${EXPLORER}/address/${FACTORY_ADDRESS}`" target="_blank" rel="noopener">{{ FACTORY_ADDRESS }}</a>
              <code v-else>{{ FACTORY_ADDRESS }}</code>
            </v-card>
          </v-col>
        </v-row>
      </v-container>
    </v-main>

    <v-footer class="text-caption text-medium-emphasis justify-center" color="transparent">
      CertChain · INF17402 Blockchains e Smart Contracts · UFES · Gustavo Sarti
    </v-footer>

    <v-snackbar v-model="ui.snack.show" :color="ui.snack.color" :timeout="ui.snack.timeout" location="bottom right" multi-line>
      <div class="d-flex align-center">
        <v-progress-circular v-if="ui.snack.loading" indeterminate size="18" width="2" class="mr-3" />
        {{ ui.snack.text }}
      </div>
      <template #actions>
        <v-btn variant="text" icon="mdi-close" @click="ui.snack.show = false" />
      </template>
    </v-snackbar>
  </v-app>
</template>

<style>
code { font-size: 0.85em; }
</style>
