import { reactive } from "vue";
import { ethers } from "ethers";
import config from "../contracts/config.json";
import FactoryArtifact from "../contracts/EventFactory.json";
import EventArtifact from "../contracts/AcademicEvent.json";
import { getReadProvider, useWallet } from "./useWallet";
import { useNotify } from "./useNotify";

const factoryIface = new ethers.Interface(FactoryArtifact.abi);
const eventIface = new ethers.Interface(EventArtifact.abi);

// `version` muda sempre que chega um evento da blockchain: as telas observam e recarregam os dados.
const live = reactive({ version: 0, decimals: 2, listening: false });
const eventNames = new Map(); // endereço do evento -> nome
const subscribed = new Set();

export const FACTORY_ADDRESS = config.factoryAddress;
export const isDeployed = () => ethers.isAddress(config.factoryAddress);
export const short = (addr) => (addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "");
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

// ------------------------------------------------------------------ decimais
// A carga horária usa o mesmo formato da Atividade 10: decimals() = 2.
// O valor de decimals() é LIDO DO CONTRATO (nunca fixo no código) e as conversões
// usam parseUnits/formatUnits com esse valor. Ex.: "1,5" h  <->  150 no contrato.

export function formatWorkload(raw) {
  const value = Number(ethers.formatUnits(raw, live.decimals));
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: live.decimals })} h`;
}

export function parseWorkload(text) {
  const clean = String(text).trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(clean)) throw new Error("Carga horária inválida. Use números, ex.: 4 ou 1,5");
  const [, frac = ""] = clean.split(".");
  if (frac.length > live.decimals) {
    throw new Error(`A carga horária aceita no máximo ${live.decimals} casas decimais.`);
  }
  return ethers.parseUnits(clean, live.decimals);
}

export function formatDate(ts) {
  return new Date(Number(ts) * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

/** "2026-12-02" (input date) -> timestamp em segundos, meio-dia UTC */
export function dateToTimestamp(isoDate) {
  return Math.floor(new Date(`${isoDate}T12:00:00Z`).getTime() / 1000);
}

// ------------------------------------------------------------------ contratos

function factory(runner = getReadProvider()) {
  return new ethers.Contract(config.factoryAddress, FactoryArtifact.abi, runner);
}
function academicEvent(address, runner = getReadProvider()) {
  return new ethers.Contract(address, EventArtifact.abi, runner);
}

async function loadDecimals() {
  try {
    live.decimals = Number(await factory().decimals());
  } catch {
    live.decimals = 2;
  }
}

async function eventName(address) {
  if (!eventNames.has(address)) eventNames.set(address, await academicEvent(address).name());
  return eventNames.get(address);
}

// ------------------------------------------------------------------ leituras

async function getEventDetails(address) {
  const [organizer, name, date, workload, finished, attendees, certificates] = await academicEvent(address).getInfo();
  eventNames.set(address, name);
  return {
    address,
    organizer,
    name,
    date: Number(date),
    workload,
    finished,
    attendees: Number(attendees),
    certificates: Number(certificates),
  };
}

async function getAllEvents() {
  const addrs = await factory().getEvents();
  const list = await Promise.all(addrs.map(getEventDetails));
  return list.reverse();
}

async function getEventsByOrganizer(account) {
  const addrs = await factory().getEventsByOrganizer(account);
  const list = await Promise.all(addrs.map(getEventDetails));
  return list.reverse();
}

async function getAttendeesWithStatus(address) {
  const ev = academicEvent(address);
  const attendees = await ev.getAttendees();
  return Promise.all(
    attendees.map(async (student) => {
      const [certified, revoked] = await Promise.all([ev.certified(student), ev.revoked(student)]);
      return { student, certified, revoked };
    })
  );
}

/** Usa a factory para consultar os certificados do aluno em todos os eventos. */
async function getCertificatesOf(student) {
  const f = factory();
  const [addrs, total] = await Promise.all([f.getCertificatesOf(student), f.totalWorkloadOf(student)]);
  const certificates = await Promise.all(addrs.map(getEventDetails));
  return { certificates, total };
}

// ------------------------------------------------------------------ transações

const ERRORS = {
  "Apenas a factory pode executar": "Apenas a factory pode executar esta ação.",
  "Apenas o organizador pode executar": "Apenas o organizador do evento pode fazer isso.",
  "Apenas o organizador do evento": "Apenas o organizador do evento pode revogar certificados.",
  "Evento ja encerrado": "Este evento já foi encerrado.",
  "Evento ainda nao encerrado": "Encerre o evento antes de emitir certificados.",
  "Endereco invalido": "Endereço inválido.",
  "Aluno sem presenca registrada": "Este aluno não tem presença registrada.",
  "Certificado ja emitido": "O certificado deste aluno já foi emitido.",
  "Presenca ja registrada": "A presença deste aluno já foi registrada.",
  "Aluno nao possui certificado": "Este aluno não possui certificado.",
  "Certificado ja revogado": "Este certificado já foi revogado.",
  "Nome do evento obrigatorio": "Informe o nome do evento.",
  "Data invalida": "Informe a data do evento.",
  "Carga horaria invalida": "Carga horária inválida (máximo de 1000 h).",
  "Evento nao criado por esta factory": "Este evento não foi criado pela CertChain.",
};

export function errorMessage(err) {
  if (err?.code === "ACTION_REJECTED" || err?.info?.error?.code === 4001) return "Transação cancelada no MetaMask.";
  if (err?.code === "INSUFFICIENT_FUNDS") return "Saldo insuficiente para pagar o gás (consiga SepoliaETH em um faucet).";
  const reason = err?.reason || err?.revert?.args?.[0];
  if (reason) return ERRORS[reason] || reason;
  return err?.shortMessage || err?.message || "Erro desconhecido.";
}

async function sendTx(successText, build) {
  const { wallet } = useWallet();
  const { notify } = useNotify();
  if (!wallet.signer) {
    notify("Conecte a carteira primeiro.", "warning");
    return null;
  }
  try {
    notify("Confirme a transação no MetaMask…", "info", { timeout: -1, loading: true });
    const tx = await build(wallet.signer);
    notify("Transação enviada. Aguardando confirmação na blockchain…", "info", { timeout: -1, loading: true });
    const receipt = await tx.wait();
    notify(successText, "success");
    live.version++;
    return receipt;
  } catch (err) {
    notify(errorMessage(err), "error", { timeout: 9000 });
    return null;
  }
}

function createEvent(name, isoDate, workloadText) {
  const workload = parseWorkload(workloadText); // lança erro se o formato estiver errado
  return sendTx("Evento criado! Um novo contrato AcademicEvent foi implantado.", (signer) =>
    factory(signer).createEvent(name.trim(), dateToTimestamp(isoDate), workload)
  );
}

function registerAttendance(eventAddress, students) {
  if (students.length === 1) {
    return sendTx("Presença registrada.", (signer) => academicEvent(eventAddress, signer).registerAttendance(students[0]));
  }
  return sendTx(`${students.length} presenças registradas.`, (signer) =>
    academicEvent(eventAddress, signer).registerAttendanceBatch(students)
  );
}

function finishEvent(eventAddress) {
  return sendTx("Evento encerrado. Agora você pode emitir os certificados.", (signer) =>
    academicEvent(eventAddress, signer).finishEvent()
  );
}

function issueCertificate(eventAddress, student) {
  return sendTx("Certificado emitido.", (signer) => academicEvent(eventAddress, signer).issueCertificate(student));
}

function issueAllCertificates(eventAddress) {
  return sendTx("Certificados emitidos para todos os presentes.", (signer) =>
    academicEvent(eventAddress, signer).issueAllCertificates()
  );
}

/** A revogação passa pela factory, que chama AcademicEvent.revoke(). */
function revokeCertificate(eventAddress, student, reason) {
  return sendTx("Certificado revogado.", (signer) => factory(signer).revokeCertificate(eventAddress, student, reason));
}

// ------------------------------------------------------------------ eventos (tempo real)

async function describeLog(log, parsed) {
  const a = parsed.args;
  switch (parsed.name) {
    case "EventCreated":
      return { icon: "mdi-calendar-plus", color: "primary", title: "Novo evento criado", detail: `${a.name} · ${formatWorkload(a.workload)}`, who: a.organizer };
    case "AttendanceRegistered":
      return { icon: "mdi-account-check", color: "secondary", title: "Presença registrada", detail: `${short(a.student)} em ${await eventName(log.address)}`, who: a.student };
    case "EventFinished":
      return { icon: "mdi-flag-checkered", color: "info", title: "Evento encerrado", detail: `${await eventName(log.address)} · ${plural(Number(a.totalAttendees), "presente", "presentes")}` };
    case "CertificateIssued":
      return { icon: "mdi-certificate", color: "success", title: "Certificado emitido", detail: `${short(a.student)} · ${await eventName(log.address)} (${formatWorkload(a.workload)})`, who: a.student };
    case "CertificateRevoked":
      return { icon: "mdi-cancel", color: "error", title: "Certificado revogado", detail: `${short(a.student)} · ${await eventName(log.address)} — ${a.reason}`, who: a.student };
    default:
      return null;
  }
}

/** Reação da interface a cada evento recebido do contrato. */
async function handleLog(log, parsed) {
  const { wallet } = useWallet();
  const { notify, addActivity } = useNotify();
  const item = await describeLog(log, parsed);
  if (!item) return;
  const isNew = addActivity({ ...item, txHash: log.transactionHash, live: true });
  if (!isNew) return;
  live.version++;

  const me = wallet.account;
  const a = parsed.args;
  if (parsed.name === "CertificateIssued" && same(a.student, me)) {
    notify(`🎓 Você recebeu um certificado: ${await eventName(log.address)}!`, "success", { timeout: 8000 });
  } else if (parsed.name === "AttendanceRegistered" && same(a.student, me)) {
    notify(`Sua presença foi registrada em ${await eventName(log.address)}.`, "secondary");
  } else if (parsed.name === "CertificateRevoked" && same(a.student, me)) {
    notify(`Seu certificado de ${await eventName(log.address)} foi revogado: ${a.reason}`, "warning", { timeout: 9000 });
  } else if (parsed.name === "EventCreated" && !same(a.organizer, me)) {
    notify(`Novo evento na CertChain: ${a.name}`, "info");
  }
}

function subscribeEvent(address, provider) {
  if (subscribed.has(address)) return;
  subscribed.add(address);
  const ev = academicEvent(address, provider);
  for (const name of ["AttendanceRegistered", "EventFinished", "CertificateIssued", "CertificateRevoked"]) {
    ev.on(name, (...args) => {
      const payload = args[args.length - 1];
      handleLog(payload.log, eventIface.parseLog(payload.log));
    });
  }
}

/** Liga os listeners: EventCreated na factory e os eventos de cada AcademicEvent. */
async function startListening() {
  if (live.listening || !isDeployed()) return;
  live.listening = true;
  const provider = getReadProvider();
  const f = factory(provider);
  f.on("EventCreated", (...args) => {
    const payload = args[args.length - 1];
    subscribeEvent(args[0], provider);
    handleLog(payload.log, factoryIface.parseLog(payload.log));
  });
  const addrs = await f.getEvents();
  addrs.forEach((a) => subscribeEvent(a, provider));
}

function stopListening() {
  // usado quando a carteira troca de rede/conta: a página recarrega e os listeners são refeitos
  live.listening = false;
  subscribed.clear();
}

/** Carrega o histórico de eventos já emitidos (feed de atividade). */
async function loadHistory() {
  const { addActivity } = useNotify();
  const provider = getReadProvider();
  const addrs = await factory(provider).getEvents();
  // Os RPCs limitam o intervalo de blocos por consulta (o do MetaMask aceita até 10.000),
  // então o histórico é buscado em partes.
  const CHUNK = 9000;
  const latest = await provider.getBlockNumber();
  const logs = [];
  for (let from = config.deployBlock || 0; from <= latest; from += CHUNK) {
    const part = await provider.getLogs({
      address: [config.factoryAddress, ...addrs],
      fromBlock: from,
      toBlock: Math.min(from + CHUNK - 1, latest),
    });
    logs.push(...part);
  }
  const items = [];
  for (const log of logs) {
    const iface = same(log.address, config.factoryAddress) ? factoryIface : eventIface;
    let parsed;
    try {
      parsed = iface.parseLog(log);
    } catch {
      continue;
    }
    if (!parsed) continue;
    const item = await describeLog(log, parsed);
    if (item) items.push({ ...item, txHash: log.transactionHash, live: false });
  }
  items.slice(-30).forEach((i) => addActivity(i));
}

export function useCertChain() {
  return {
    live,
    loadDecimals,
    getAllEvents,
    getEventsByOrganizer,
    getEventDetails,
    getAttendeesWithStatus,
    getCertificatesOf,
    createEvent,
    registerAttendance,
    finishEvent,
    issueCertificate,
    issueAllCertificates,
    revokeCertificate,
    startListening,
    stopListening,
    loadHistory,
  };
}
