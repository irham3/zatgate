// SPDX-License-Identifier: MIT
pragma solidity ^0.8.31;

import {Script, console} from "forge-std/Script.sol";
import {ShieldedPass} from "../src/ShieldedPass.sol";

contract Deploy is Script {
    function run() external {
        address attester = vm.envAddress("ATTESTER_ADDRESS");
        vm.startBroadcast();
        ShieldedPass pass = new ShieldedPass(attester);
        // Demo prices: 0.001 and 0.003 TAZ.
        pass.setPrice(1, 100_000);
        pass.setPrice(2, 300_000);
        vm.stopBroadcast();
        console.log("ShieldedPass", address(pass));
    }
}
