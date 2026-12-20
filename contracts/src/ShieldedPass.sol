// SPDX-License-Identifier: MIT
pragma solidity ^0.8.31;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ZecPayable} from "./ZecPayable.sol";

/// @notice Example consumer: an event pass bought with shielded ZEC.
contract ShieldedPass is ERC721, ZecPayable {
    uint256 public totalMinted;
    mapping(uint256 tokenId => uint32 itemId) public itemOf;
    mapping(bytes32 orderRef => uint256 tokenId) public passOfOrder;

    constructor(address attester_) ERC721("Zatgate Pass", "ZPASS") ZecPayable(attester_) {}

    function _onZecPaid(address recipient, uint32 itemId, bytes32 orderRef) internal override {
        uint256 tokenId = ++totalMinted;
        itemOf[tokenId] = itemId;
        passOfOrder[orderRef] = tokenId;
        // Last: state is final before the receiver callback. A rejecting recipient only fails its own order.
        _safeMint(recipient, tokenId);
    }
}
