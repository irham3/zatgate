// SPDX-License-Identifier: MIT
pragma solidity ^0.8.31;

/// @notice Inherit this to let a BNB Chain contract act on shielded ZEC payments.
/// @dev The attester is the merchant's watcher. It holds a view-only Zcash key, so it can
/// see payments to the merchant but cannot spend them. The chain trusts it on whether a
/// payment arrived; it cannot reuse one payment twice.
abstract contract ZecPayable {
    address public immutable merchant;
    address public attester;

    /// @notice Price per item in zatoshi (1 ZEC = 1e8). Zero means not for sale.
    mapping(uint32 itemId => uint64 priceZat) public priceZat;
    mapping(bytes32 paymentId => bool) public settled;

    event ZecPaid(bytes32 indexed paymentId, bytes32 indexed orderRef, address indexed recipient, uint32 itemId);
    event PriceSet(uint32 indexed itemId, uint64 priceZat);
    event AttesterSet(address attester);

    error ZeroAddress();
    error NotMerchant();
    error NotAttester();
    error NotForSale(uint32 itemId);
    error AlreadySettled(bytes32 paymentId);

    modifier onlyMerchant() {
        _checkMerchant();
        _;
    }

    constructor(address attester_) {
        merchant = msg.sender;
        _setAttester(attester_);
    }

    function setAttester(address attester_) external onlyMerchant {
        _setAttester(attester_);
    }

    function setPrice(uint32 itemId, uint64 zat) public onlyMerchant {
        priceZat[itemId] = zat;
        emit PriceSet(itemId, zat);
    }

    /// @param paymentId keccak256 of the Zcash txid and memo.
    /// @param orderRef keccak256 of the memo, so a buyer can find their own order.
    function settle(address recipient, uint32 itemId, bytes32 paymentId, bytes32 orderRef) external {
        if (msg.sender != attester) revert NotAttester();
        if (priceZat[itemId] == 0) revert NotForSale(itemId);
        if (settled[paymentId]) revert AlreadySettled(paymentId);
        settled[paymentId] = true;
        emit ZecPaid(paymentId, orderRef, recipient, itemId);
        _onZecPaid(recipient, itemId, orderRef);
    }

    function _setAttester(address attester_) private {
        if (attester_ == address(0)) revert ZeroAddress();
        attester = attester_;
        emit AttesterSet(attester_);
    }

    function _checkMerchant() private view {
        if (msg.sender != merchant) revert NotMerchant();
    }

    function _onZecPaid(address recipient, uint32 itemId, bytes32 orderRef) internal virtual;
}
