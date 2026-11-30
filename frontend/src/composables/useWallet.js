import { reactive, computed, markRaw } from "vue";
import { ethers } from "ethers";
import config from "../contracts/config.json";

const SEPOLIA = 11155111;
const LOCAL = 31337;

const NETWORKS = {
  [SEPOLIA]: {
    chainName: "Sepolia",
    rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
    nativeCurrency: { name: "Sepolia Ether", symbol: "SepoliaETH", decimals: 18 },
    blockExplorerUrls: ["https://sepolia.etherscan.io"],
  },
  [LOCAL]: {
    chainName: "Hardhat Local",
    rpcUrls: ["http://127.0.0.1:8545"],
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    blockExplorerUrls: null,
  },
};

const wallet = reactive({
  account: null,
  chainId: null,
  signer: null,
  browserProvider: null,
  connecting: false,
  error: "",
});

let readProvider = null;

export const TARGET_CHAIN_ID = config.chainId;
export const TARGET_NETWORK = NETWORKS[config.chainId] || { chainName: `chainId ${config.chainId}` };
export const EXPLORER = TARGET_NETWORK.blockExplorerUrls?.[0] || null;

/** Provider só de leitura: usa o MetaMask quando conectado na rede certa, senão um RPC público. */
export function getReadProvider() {
  if (wallet.browserProvider && wallet.chainId === TARGET_CHAIN_ID) return wallet.browserProvider;
  if (!readProvider) {
    const url = import.meta.env.VITE_RPC_URL || TARGET_NETWORK.rpcUrls?.[0];
    readProvider = new ethers.JsonRpcProvider(url, TARGET_CHAIN_ID, { staticNetwork: true });
  }
  return readProvider;
}

async function ensureNetwork() {
  const hex = "0x" + TARGET_CHAIN_ID.toString(16);
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
  } catch (err) {
    if (err.code === 4902 && NETWORKS[TARGET_CHAIN_ID]) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{ chainId: hex, ...NETWORKS[TARGET_CHAIN_ID] }],
      });
    } else {
      throw err;
    }
  }
}

async function refresh() {
  const provider = new ethers.BrowserProvider(window.ethereum, "any");
  const accounts = await provider.send("eth_accounts", []);
  const net = await provider.getNetwork();
  // markRaw: objetos do ethers usam campos privados (#) e não podem virar Proxy reativo do Vue
  wallet.browserProvider = markRaw(provider);
  wallet.chainId = Number(net.chainId);
  wallet.account = accounts[0] ? ethers.getAddress(accounts[0]) : null;
  wallet.signer = wallet.account ? markRaw(await provider.getSigner()) : null;
}

let listenersAttached = false;
function attachListeners() {
  if (listenersAttached || !window.ethereum?.on) return;
  listenersAttached = true;
  window.ethereum.on("accountsChanged", () => refresh());
  window.ethereum.on("chainChanged", () => window.location.reload());
}

export function useWallet() {
  const hasMetaMask = typeof window !== "undefined" && !!window.ethereum;
  const wrongNetwork = computed(() => !!wallet.account && wallet.chainId !== TARGET_CHAIN_ID);

  async function connect() {
    wallet.error = "";
    if (!window.ethereum) {
      wallet.error = "MetaMask não encontrado. Instale a extensão para usar a DApp.";
      return;
    }
    wallet.connecting = true;
    try {
      await window.ethereum.request({ method: "eth_requestAccounts" });
      await ensureNetwork();
      await refresh();
      attachListeners();
    } catch (err) {
      if (err.code === 4001) wallet.error = "Conexão recusada no MetaMask.";
      else if (err.code === -32002) wallet.error = "Já existe um pedido aberto no MetaMask. Abra a extensão para aprovar.";
      else wallet.error = err.message || "Não foi possível conectar.";
    } finally {
      wallet.connecting = false;
    }
  }

  /** Reconecta sem abrir popup se o site já foi autorizado antes. */
  async function restore() {
    if (!window.ethereum) return;
    const accounts = await window.ethereum.request({ method: "eth_accounts" });
    if (accounts.length) {
      await refresh();
      attachListeners();
    }
  }

  return { wallet, hasMetaMask, wrongNetwork, connect, restore, switchNetwork: ensureNetwork };
}
