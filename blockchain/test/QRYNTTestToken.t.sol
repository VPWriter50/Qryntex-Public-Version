// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {QRYNTTestToken} from "../contracts/QRYNTTestToken.sol";

contract QRYNTTestTokenTest is Test {
    QRYNTTestToken internal token;
    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal outsider = makeAddr("outsider");

    function setUp() public {
        vm.prank(owner);
        token = new QRYNTTestToken(owner);
    }

    function testMetadata() public view {
        assertEq(token.name(), "Qryntex Test Token");
        assertEq(token.symbol(), "QRYNT");
        assertEq(token.decimals(), 18);
        assertEq(token.totalSupply(), 0);
        assertEq(token.owner(), owner);
    }

    function testOwnerCanMintForTesting() public {
        uint256 amount = 250 ether;
        vm.prank(owner);
        token.mintForTesting(alice, amount);
        assertEq(token.balanceOf(alice), amount);
        assertEq(token.totalSupply(), amount);
    }

    function testNonOwnerCannotMint() public {
        vm.prank(outsider);
        vm.expectRevert();
        token.mintForTesting(alice, 1 ether);
    }

    function testCannotMintToZeroAddress() public {
        vm.prank(owner);
        vm.expectRevert("QRYNT: zero recipient");
        token.mintForTesting(address(0), 1 ether);
    }

    function testCannotMintZeroAmount() public {
        vm.prank(owner);
        vm.expectRevert("QRYNT: zero amount");
        token.mintForTesting(alice, 0);
    }

    function testCannotExceedTestMintCap() public {
        vm.prank(owner);
        vm.expectRevert("QRYNT: test cap exceeded");
        token.mintForTesting(alice, token.MAX_TEST_MINT() + 1);
    }

    function testTransferBetweenTestWallets() public {
        vm.prank(owner);
        token.mintForTesting(alice, 100 ether);

        vm.prank(alice);
        bool success = token.transfer(bob, 35 ether);

        assertTrue(success);
        assertEq(token.balanceOf(alice), 65 ether);
        assertEq(token.balanceOf(bob), 35 ether);
        assertEq(token.totalSupply(), 100 ether);
    }

    function testCannotMintPastCapAcrossMultipleMints() public {
        vm.prank(owner);
        token.mintForTesting(alice, token.MAX_TEST_MINT());

        vm.prank(owner);
        vm.expectRevert("QRYNT: test cap exceeded");
        token.mintForTesting(bob, 1);
    }
}
