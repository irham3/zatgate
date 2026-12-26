// SPDX-License-Identifier: MIT
pragma solidity ^0.8.31;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ZecPayable} from "../ZecPayable.sol";

contract PassShop is ERC721, ZecPayable {
    uint256 public totalMinted;

    constructor(address attester_)
        ERC721("My Pass", "PASS")
        ZecPayable(attester_)
    {}

    function _onZecPaid(address recipient, uint32, bytes32)
        internal
        override
    {
        _safeMint(recipient, ++totalMinted);
    }
}
