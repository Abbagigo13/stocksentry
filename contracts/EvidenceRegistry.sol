// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title EvidenceRegistry
 * @notice Permissionless, immutable registry of SHA-256 evidence hashes.
 * @dev Intended for Base Sepolia (chain ID 84532). Builder Code attribution
 * (ERC-8021) is appended to calldata offchain; the contract ignores trailing
 * calldata. Anchoring proves existence of a hash and its first anchorer only,
 * not the truth of the record content. Hashes are supplied, not computed or
 * validated against record contents. There is no owner or administrative role.
 */
contract EvidenceRegistry {
    /// @notice Metadata recorded for the first successful anchor of a hash.
    struct Anchor {
        /// @notice Address that first anchored the hash.
        address anchorer;
        /// @notice Block timestamp in seconds when the hash was anchored.
        uint64 timestamp;
        /// @notice Block number in which the hash was anchored.
        uint64 blockNumber;
    }

    /// @dev First-anchor metadata by evidence hash; a zero anchorer means absent.
    mapping(bytes32 => Anchor) private _anchors;

    /// @notice The supplied evidence hash is zero.
    error ZeroHash();

    /// @notice The evidence hash already has an immutable first anchor.
    /// @param evidenceHash Hash that was already anchored.
    /// @param anchorer Address that first anchored the hash.
    /// @param timestamp Timestamp of the first anchor.
    error AlreadyAnchored(bytes32 evidenceHash, address anchorer, uint64 timestamp);

    /// @notice The batch contains no hashes.
    error EmptyBatch();

    /// @notice The batch exceeds the maximum of 50 hashes.
    error BatchTooLarge();

    /// @notice Emitted for each successfully anchored evidence hash.
    /// @param evidenceHash SHA-256 evidence hash supplied by the caller.
    /// @param anchorer Address that first anchored the hash.
    /// @param timestamp Block timestamp at anchoring.
    event Anchored(bytes32 indexed evidenceHash, address indexed anchorer, uint64 timestamp);

    /// @notice Anchor a nonzero evidence hash permanently for the caller.
    /// @dev Reverts with ZeroHash or AlreadyAnchored; existing anchors never change.
    /// @param evidenceHash SHA-256 evidence hash to anchor.
    function anchor(bytes32 evidenceHash) external {
        _anchor(evidenceHash);
    }

    /// @notice Atomically anchor between one and 50 evidence hashes for the caller.
    /// @dev An invalid, duplicate, or previously anchored hash reverts the entire
    /// batch, including all writes and events. Emits Anchored once per hash.
    /// @param hashes SHA-256 evidence hashes to anchor.
    function anchorMany(bytes32[] calldata hashes) external {
        uint256 length = hashes.length;
        if (length == 0) revert EmptyBatch();
        if (length > 50) revert BatchTooLarge();

        for (uint256 i = 0; i < length; ++i) {
            _anchor(hashes[i]);
        }
    }

    /// @notice Retrieve the immutable first-anchor metadata for an evidence hash.
    /// @param evidenceHash Hash whose metadata is requested.
    /// @return anchorer First anchorer, or the zero address if absent.
    /// @return timestamp Anchoring timestamp, or zero if absent.
    /// @return blockNumber Anchoring block number, or zero if absent.
    function getAnchor(bytes32 evidenceHash)
        external
        view
        returns (address anchorer, uint64 timestamp, uint64 blockNumber)
    {
        Anchor storage record = _anchors[evidenceHash];
        return (record.anchorer, record.timestamp, record.blockNumber);
    }

    /// @notice Check whether an evidence hash has been anchored.
    /// @param evidenceHash Hash to check.
    /// @return True if the hash has a first anchor, otherwise false.
    function isAnchored(bytes32 evidenceHash) external view returns (bool) {
        return _anchors[evidenceHash].anchorer != address(0);
    }

    /// @dev Validate and store a first anchor for msg.sender, then emit Anchored.
    /// Timestamp and block number are recorded as uint64 values.
    /// @param evidenceHash Nonzero, previously unanchored evidence hash.
    function _anchor(bytes32 evidenceHash) private {
        if (evidenceHash == bytes32(0)) revert ZeroHash();

        Anchor storage record = _anchors[evidenceHash];
        if (record.anchorer != address(0)) {
            revert AlreadyAnchored(evidenceHash, record.anchorer, record.timestamp);
        }

        uint64 timestamp = uint64(block.timestamp);
        record.anchorer = msg.sender;
        record.timestamp = timestamp;
        record.blockNumber = uint64(block.number);

        emit Anchored(evidenceHash, msg.sender, timestamp);
    }
}
