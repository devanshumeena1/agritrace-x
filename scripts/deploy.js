
const hre = require("hardhat");

async function main() {
    const AgriTrace = await hre.ethers.getContractFactory("AgriTrace");

    console.log("Deploying AgriTrace contract...");

    const contract = await AgriTrace.deploy();

    await contract.waitForDeployment();

    const address = await contract.getAddress();

    console.log("AgriTrace deployed successfully!");
    console.log("Contract address:", address);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
