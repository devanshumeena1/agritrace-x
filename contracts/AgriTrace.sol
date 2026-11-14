
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract AgriTrace {
    address public owner;

    mapping(bytes32 => bytes32) private recordHashes;

    event RecordStored(
        bytes32 indexed batchId,
        bytes32 recordHash,
        address indexed submittedBy
    );

    constructor() {
        owner = msg.sender;
    }

    function storeRecordHash(
        bytes32 batchId,
        bytes32 recordHash
    ) public {
        require(msg.sender == owner, "Only owner can submit");

        require(
            recordHashes[batchId] == bytes32(0),
            "Batch already registered"
        );

        recordHashes[batchId] = recordHash;

        emit RecordStored(batchId, recordHash, msg.sender);
    }

    function verifyRecord(
        bytes32 batchId,
        bytes32 recordHash
    ) public view returns (bool) {
        return recordHashes[batchId] == recordHash;
    }
}
