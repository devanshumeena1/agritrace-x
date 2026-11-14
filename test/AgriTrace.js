
const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AgriTrace", function () {
  let contract;
  let owner;
  let otherUser;

  beforeEach(async function () {
    [owner, otherUser] = await ethers.getSigners();

    const AgriTrace = await ethers.getContractFactory("AgriTrace");
    contract = await AgriTrace.deploy();

    await contract.waitForDeployment();
  });

  it("Should set the deployer as owner", async function () {
    expect(await contract.owner()).to.equal(owner.address);
  });

  it("Should store a batch record hash", async function () {
    const batchId = ethers.id("APPLE001");
    const recordHash = ethers.sha256(
      ethers.toUtf8Bytes("Apple quality report")
    );

    await contract.storeRecordHash(batchId, recordHash);

    expect(
      await contract.verifyRecord(batchId, recordHash)
    ).to.equal(true);
  });

  it("Should reject duplicate batch registration", async function () {
    const batchId = ethers.id("APPLE001");
    const recordHash = ethers.sha256(
      ethers.toUtf8Bytes("Apple quality report")
    );

    await contract.storeRecordHash(batchId, recordHash);

    await expect(
      contract.storeRecordHash(batchId, recordHash)
    ).to.be.revertedWith("Batch already registered");
  });

  it("Should reject unauthorized users", async function () {
    const batchId = ethers.id("APPLE002");
    const recordHash = ethers.sha256(
      ethers.toUtf8Bytes("Another quality report")
    );

    await expect(
      contract.connect(otherUser).storeRecordHash(batchId, recordHash)
    ).to.be.revertedWith("Only owner can submit");
  });
});
