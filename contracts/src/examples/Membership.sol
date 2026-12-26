// SPDX-License-Identifier: MIT
pragma solidity ^0.8.31;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ZecPayable} from "../ZecPayable.sol";

contract Membership is ZecPayable {
    mapping(address member => uint256 until) public paidUntil;

    constructor(address attester_) ZecPayable(attester_) {}

    function _onZecPaid(address recipient, uint32, bytes32)
        internal
        override
    {
        uint256 from = Math.max(paidUntil[recipient], block.timestamp);
        paidUntil[recipient] = from + 30 days;
    }
}
