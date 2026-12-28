// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/**
 * QRYNT Test Token
 * Non-commercial test asset. No monetary value, redemption, or investment rights.
 * Owner-controlled minting is intended only for controlled testnet experiments.
 *
 * Uses OpenZeppelin Contracts v5.4.0; install and pin that dependency before compiling:
 * forge install OpenZeppelin/openzeppelin-contracts@v5.4.0
 */
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract QRYNTTestToken is ERC20, Ownable {
    uint256 public constant MAX_TEST_MINT = 1_000_000_000 ether;

    event TestTokensMinted(address indexed recipient, uint256 amount);

    constructor(address initialOwner)
        ERC20("Qryntex Test Token", "QRYNT")
        Ownable(initialOwner)
    {}

    function mintForTesting(address recipient, uint256 amount) external onlyOwner {
        require(recipient != address(0), "QRYNT: zero recipient");
        require(amount > 0, "QRYNT: zero amount");
        require(totalSupply() + amount <= MAX_TEST_MINT, "QRYNT: test cap exceeded");
        _mint(recipient, amount);
        emit TestTokensMinted(recipient, amount);
    }
}
