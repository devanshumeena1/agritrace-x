
const { ethers } = require("ethers");

const rpcUrl = process.env.AMOY_RPC_URL;
const contractAddress = process.env.CONTRACT_ADDRESS;

const contractABI = [
  "function storeRecordHash(bytes32 batchId, bytes32 recordHash) external",
  "function verifyRecord(bytes32 batchId, bytes32 recordHash) external view returns (bool)",
  "function owner() external view returns (address)"
];

const isConfigured = Boolean(rpcUrl && contractAddress);

const provider = isConfigured ? new ethers.JsonRpcProvider(rpcUrl) : null;

const notConfiguredError = () =>
  new Error("Blockchain is not configured (missing AMOY_RPC_URL or CONTRACT_ADDRESS)");

const contract = isConfigured
  ? new ethers.Contract(contractAddress, contractABI, provider)
  : {
      verifyRecord: async () => {
        throw notConfiguredError();
      },
      storeRecordHash: async () => {
        throw notConfiguredError();
      },
      owner: async () => {
        throw notConfiguredError();
      },
      getAddress: async () => {
        throw notConfiguredError();
      }
    };

module.exports = {
  provider,
  contract,
  contractABI,
  isConfigured
};
