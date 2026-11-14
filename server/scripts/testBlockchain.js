
require("dotenv").config();

const { provider, contract } =
  require("../config/blockchain");

async function main() {
  const network = await provider.getNetwork();
  const owner = await contract.owner();

  console.log("Connected chain ID:", network.chainId.toString());
  console.log("Contract owner:", owner);
}

main().catch(console.error);
