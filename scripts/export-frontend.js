// Copia as ABIs dos contratos e o endereço da factory para o front (frontend/src/contracts).
const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "..", "frontend", "src", "contracts");

function exportAbis(hre) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const name of ["EventFactory", "AcademicEvent"]) {
    const { abi } = hre.artifacts.readArtifactSync(name);
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({ abi }, null, 2) + "\n");
  }
}

function exportConfig({ chainId, factoryAddress, deployBlock }) {
  fs.mkdirSync(OUT, { recursive: true });
  const config = { chainId, factoryAddress, deployBlock };
  fs.writeFileSync(path.join(OUT, "config.json"), JSON.stringify(config, null, 2) + "\n");
}

module.exports = { exportAbis, exportConfig };

// Uso direto: npx hardhat run scripts/export-frontend.js  (só atualiza as ABIs)
if (require.main === module) {
  const hre = require("hardhat");
  hre.run("compile").then(() => {
    exportAbis(hre);
    console.log("ABIs exportadas para frontend/src/contracts");
  });
}
