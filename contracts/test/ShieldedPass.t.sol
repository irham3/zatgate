// SPDX-License-Identifier: MIT
pragma solidity ^0.8.31;

import {Test} from "forge-std/Test.sol";
import {ShieldedPass} from "../src/ShieldedPass.sol";
import {ZecPayable} from "../src/ZecPayable.sol";

contract ShieldedPassTest is Test {
    ShieldedPass pass;
    address attester = makeAddr("attester");
    address buyer = makeAddr("buyer");
    bytes32 constant PAYMENT = keccak256("txid+memo");
    bytes32 constant ORDER = keccak256("memo");

    function setUp() public {
        pass = new ShieldedPass(attester);
        pass.setPrice(1, 100_000);
    }

    function test_attestedPaymentMintsOnce() public {
        vm.startPrank(attester);
        pass.settle(buyer, 1, PAYMENT, ORDER);
        assertEq(pass.ownerOf(1), buyer);
        assertEq(pass.passOfOrder(ORDER), 1);

        vm.expectRevert(abi.encodeWithSelector(ZecPayable.AlreadySettled.selector, PAYMENT));
        pass.settle(buyer, 1, PAYMENT, ORDER);
        assertEq(pass.totalMinted(), 1);
    }

    function test_onlyAttesterSettles() public {
        vm.prank(buyer);
        vm.expectRevert(ZecPayable.NotAttester.selector);
        pass.settle(buyer, 1, PAYMENT, ORDER);
    }

    function test_unpricedItemRejected() public {
        vm.prank(attester);
        vm.expectRevert(abi.encodeWithSelector(ZecPayable.NotForSale.selector, 9));
        pass.settle(buyer, 9, PAYMENT, ORDER);
    }

    function test_onlyMerchantConfigures() public {
        vm.startPrank(buyer);
        vm.expectRevert(ZecPayable.NotMerchant.selector);
        pass.setPrice(1, 1);
        vm.expectRevert(ZecPayable.NotMerchant.selector);
        pass.setAttester(buyer);
    }
}
