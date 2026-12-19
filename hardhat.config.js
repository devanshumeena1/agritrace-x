require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

module.exports = {
  solidity: "0.8.24",

  paths: {
    cache: "./cache",
    artifacts: "./artifacts"
  },

  networks: {
    amoy: {
      url: process.env.AMOY_RPC_URL,
      chainId: 80002,
      accounts: process.env.PRIVATE_KEY
        ? [process.env.PRIVATE_KEY]
        : [],
    },
  },
};