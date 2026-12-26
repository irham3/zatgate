// SPDX-License-Identifier: MIT
pragma solidity ^0.8.31;

import {ZecPayable} from "../ZecPayable.sol";

contract StoreCredit is ZecPayable {
    mapping(address customer => uint256 zat) public credit;

    constructor(address attester_) ZecPayable(attester_) {}

    function _onZecPaid(address recipient, uint32 itemId, bytes32)
        internal
        override
    {
        credit[recipient] += priceZat[itemId];
    }
}
