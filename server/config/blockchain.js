
const { ethers } = require("ethers");

const provider = new ethers.JsonRpcProvider(
  process.env.AMOY_RPC_URL
);

const contractAddress = process.env.CONTRACT_ADDRESS;

const contractABI = [
  "function storeRecordHash(bytes32 batchId, bytes32 recordHash) external",
  "function verifyRecord(bytes32 batchId, bytes32 recordHash) external view returns (bool)",
  "function owner() external view returns (address)"
];

const contract = new ethers.Contract(
  contractAddress,
  contractABI,
  provider
);

module.exports = {
  provider,
  contract,
  contractABI
};
