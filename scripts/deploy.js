// Deploy da EventFactory.
//   Rede local:  npx hardhat node   (em outro terminal)  +  npm run deploy:local
//   Sepolia:     preencha o .env  +  npm run deploy:sepolia
const hre = require("hardhat");
const { exportAbis, exportConfig } = require("./export-frontend");

async function main() {
  const { ethers, network } = hre;
  if (network.name === "hardhat") {
    console.log("Use --network localhost (com 'npx hardhat node' rodando) ou --network sepolia.");
    return;
  }

  const [deployer] = await ethers.getSigners();
  const saldo = await ethers.provider.getBalance(deployer.address);
  console.log(`Rede: ${network.name}`);
  console.log(`Conta: ${deployer.address} (saldo ${ethers.formatEther(saldo)} ETH)`);

  const factory = await ethers.deployContract("EventFactory");
  await factory.waitForDeployment();
  const receipt = await factory.deploymentTransaction().wait();

  const factoryAddress = await factory.getAddress();
  const { chainId } = await ethers.provider.getNetwork();

  exportAbis(hre);
  exportConfig({ chainId: Number(chainId), factoryAddress, deployBlock: receipt.blockNumber });

  console.log(`EventFactory publicada em: ${factoryAddress}`);
  console.log(`Bloco do deploy: ${receipt.blockNumber}`);
  if (network.name === "sepolia") {
    console.log(`Etherscan: https://sepolia.etherscan.io/address/${factoryAddress}`);
  }
  console.log("Endereço e ABIs salvos em frontend/src/contracts/");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
