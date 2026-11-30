import { reactive } from "vue";

// Fila global de avisos (snackbar) e feed de atividade (eventos recebidos da blockchain).
const ui = reactive({
  snack: { show: false, text: "", color: "info", timeout: 5000, loading: false },
  activity: [], // { id, icon, color, title, detail, time, txHash }
});

export function useNotify() {
  function notify(text, color = "info", { timeout = 5000, loading = false } = {}) {
    Object.assign(ui.snack, { show: false });
    // nextTick implícito: reabre o snackbar com o novo texto
    setTimeout(() => Object.assign(ui.snack, { show: true, text, color, timeout, loading }), 10);
  }

  function addActivity(item) {
    const id = `${item.txHash || ""}-${item.title}-${item.detail}`;
    if (ui.activity.some((a) => a.id === id)) return false;
    ui.activity.unshift({ id, time: new Date(), ...item });
    if (ui.activity.length > 50) ui.activity.pop();
    return true;
  }

  return { ui, notify, addActivity };
}
