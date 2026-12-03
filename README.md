# CertChain

DApp de **certificados de eventos acadêmicos** na blockchain (palestras, minicursos, semanas acadêmicas, monitorias).
Projeto final de **INF17402 - Blockchains e Smart Contracts** (UFES, Profa. Roberta Lima Gomes).

**Alunos:** Gustavo Breda Sarti e Jullie de Castro Quadros

| |  |
|---|---|
| DApp (http) | https://certchain-dapp.vercel.app |
| EventFactory (Sepolia) | [`0x8b37BC8F493c34fB6d53C2826f7a27702De14dcC`](https://sepolia.etherscan.io/address/0x8b37BC8F493c34fB6d53C2826f7a27702De14dcC) |
| Vídeo dos testes | _preencher_ |

## O problema

Certificados de eventos acadêmicos costumam ser PDFs: fáceis de falsificar ou editar, e verificá-los depende de
contatar o organizador ou de um site que pode sair do ar. Na CertChain, o organizador cria o evento, registra a
presença dos participantes pelo endereço Ethereum e emite os certificados on-chain. Qualquer pessoa (um recrutador,
a coordenação do curso) verifica, só com o endereço do aluno, quais certificados são autênticos e quantas horas valem.

## Requisitos do projeto

| Requisito | Onde está |
|---|---|
| DApp com interface, acessível via http | `frontend/` (Vue 3 + Vuetify + ethers v6), publicada na Vercel |
| Contratos na Sepolia | `scripts/deploy.js` (`npm run deploy:sepolia`) |
| **Modifiers** | `AcademicEvent`: `onlyFactory`, `onlyOrganizer`, `eventOpen`, `eventFinished`, `validStudent`, `onlyAttendee`, `notAlreadyIssued`. `EventFactory`: `validEventData`, `onlyKnownEvent`, `onlyEventOrganizer` |
| **Eventos** + interface reagindo | `EventCreated`, `RevocationRequested`, `AttendanceRegistered`, `EventFinished`, `CertificateIssued`, `CertificateRevoked`. O front escuta com `contract.on(...)` (`useCertChain.js`): atualiza as telas, alimenta o feed "Atividade na blockchain" e avisa o aluno ("Você recebeu um certificado!") |
| **Contract Factory** cria contratos | `EventFactory.createEvent()` faz `new AcademicEvent(...)` para cada evento |
| **Factory chama contrato criado por ela** | `EventFactory.revokeCertificate()` chama `AcademicEvent.revoke()` (que só aceita a factory, via `onlyFactory`). `getCertificatesOf()` e `totalWorkloadOf()` consultam `hasValidCertificate()`/`workload()` de cada evento |
| **Testes unitários** | `test/CertChain.test.js` (Hardhat + Mocha/Chai), 23 testes |

## Contratos

### `EventFactory` (contrato principal)
- `createEvent(nome, data, cargaHoraria)`: implanta um `AcademicEvent`; quem chama vira o organizador.
- `revokeCertificate(evento, aluno, motivo)`: só o organizador daquele evento; a factory chama `revoke()` no evento.
- `getCertificatesOf(aluno)`, `totalWorkloadOf(aluno)`, `getEvents()`, `getEventsByOrganizer(addr)`, `decimals()`.

### `AcademicEvent` (criado pela factory)
- `registerAttendance(aluno)` / `registerAttendanceBatch(alunos)`: organizador, enquanto o evento está aberto.
- `finishEvent()`: encerra as presenças.
- `issueCertificate(aluno)` / `issueAllCertificates()`: só depois de encerrado e só para quem teve presença.
- `revoke(aluno, motivo)`: só a factory.
- `hasValidCertificate(aluno)`, `getAttendees()`, `getInfo()`, `decimals()`.

### Carga horária e decimais
Segue o mesmo formato da Atividade 10 (`decimals()` retorna **2**): a carga horária é guardada como inteiro com
2 casas decimais. `400` = 4,00 h e `150` = 1,50 h. O front **lê `decimals()` do contrato** e converte com
`ethers.parseUnits(valor, decimals)` / `ethers.formatUnits(valor, decimals)`; o campo aceita "1,5" e recusa mais de
2 casas decimais.

## Como rodar

Pré-requisitos: Node.js LTS e a extensão MetaMask.

```bash
npm install
npm test                         # 23 testes unitários
```

### Rede local (Hardhat)
```bash
npx hardhat node                 # terminal 1: blockchain local
npm run deploy:local             # terminal 2: publica a EventFactory e gera frontend/src/contracts/config.json
cd frontend && npm install && npm run dev    # terminal 3: http://localhost:5173
```
No MetaMask, importe uma das contas impressas pelo `npx hardhat node` (rede Hardhat Local, chainId 31337).

### Sepolia
1. Copie `.env.example` para `.env` e preencha `SEPOLIA_RPC_URL` (Alchemy/Infura) e `PRIVATE_KEY`
   (carteira com SepoliaETH de um faucet). O `.env` está no `.gitignore`.
2. `npm run deploy:sepolia`. O script mostra o endereço da factory e atualiza `frontend/src/contracts/config.json`.
3. Faça commit do `config.json` atualizado e publique o front.

### Publicar o front (Vercel)
Na Vercel, importe o repositório e configure:
- **Root Directory:** `frontend`
- **Framework Preset:** Vite (build `npm run build`, saída `dist`)

## Estrutura

```
contracts/          EventFactory.sol, AcademicEvent.sol
test/               CertChain.test.js
scripts/            deploy.js, export-frontend.js
frontend/
  src/composables/  useWallet.js (MetaMask/rede), useCertChain.js (contratos, decimais, eventos), useNotify.js
  src/components/   OrganizerPanel, EventManager, StudentPanel, VerifyPanel, ActivityFeed, CertificateCard
  src/contracts/    ABIs e config.json (endereço da factory) gerados pelo deploy
```
