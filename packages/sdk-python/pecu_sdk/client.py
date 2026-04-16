# SPDX-License-Identifier: Apache-2.0
# Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

"""
Pecu Novus Python SDK — PecuClient

Covers all 45+ JSON-RPC methods:
  eth_*          EVM / MetaMask-compatible
  erc20_*        ERC-20 token interface
  pecu_*         Native Pecu operations
  pnp16_*        PNP16 token deployment & management
  escrow_*       MVault escrow contracts
  transfercard_* Transfer Card creation & redemption
  css_*          Cold Storage System
  gak_*          General Access Key
  dak_*          Development Access Key

Usage::

    from pecu_sdk import PecuClient

    client = PecuClient("http://localhost:8545")
    wallet = client.create_wallet()
    balance = client.get_balance(wallet["evmAddress"])
"""

from __future__ import annotations

import time
from decimal import Decimal
from typing import Any, Optional
from urllib.request import Request, urlopen
from urllib.error import URLError
import json


# ─── Exceptions ────────────────────────────────────────────────────────────


class PecuRpcError(Exception):
    """Raised when the JSON-RPC server returns an error response."""

    def __init__(self, code: int, message: str, method: str) -> None:
        super().__init__(f"[{method}] RPC error {code}: {message}")
        self.code = code
        self.rpc_message = message
        self.method = method


# ─── Constants ─────────────────────────────────────────────────────────────

PECU_DECIMALS = 15
PECU_UNIT = 10**PECU_DECIMALS
DEFAULT_RPC_URL = "http://localhost:8545"


# ─── PecuClient ────────────────────────────────────────────────────────────


class PecuClient:
    """
    Synchronous Pecu Novus JSON-RPC client.

    :param rpc_url: Node RPC endpoint. Default: http://localhost:8545
    :param timeout: Request timeout in seconds. Default: 10
    :param retries: Number of retries on network error. Default: 2
    """

    def __init__(
        self,
        rpc_url: str = DEFAULT_RPC_URL,
        timeout: int = 10,
        retries: int = 2,
    ) -> None:
        self.rpc_url = rpc_url
        self.timeout = timeout
        self.retries = retries
        self._request_id = 1

    # ── Raw RPC ────────────────────────────────────────────────────────

    def call(self, method: str, params: list[Any] | None = None) -> Any:
        """
        Make a raw JSON-RPC call.

        :param method: RPC method name (e.g. "pecu_getNetworkInfo")
        :param params: List of parameters
        :returns: The ``result`` field from the response
        :raises PecuRpcError: If the server returns an error
        :raises URLError: On network failure after all retries
        """
        req_id = self._request_id
        self._request_id += 1

        payload = json.dumps(
            {"jsonrpc": "2.0", "method": method, "params": params or [], "id": req_id}
        ).encode()

        last_error: Exception | None = None
        for attempt in range(self.retries + 1):
            try:
                req = Request(
                    self.rpc_url,
                    data=payload,
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urlopen(req, timeout=self.timeout) as resp:
                    data = json.loads(resp.read())

                if "error" in data and data["error"] is not None:
                    err = data["error"]
                    raise PecuRpcError(err["code"], err["message"], method)

                return data.get("result")

            except PecuRpcError:
                raise
            except Exception as exc:
                last_error = exc
                if attempt < self.retries:
                    time.sleep(0.3 * (attempt + 1))

        raise last_error  # type: ignore[misc]

    # ═══════════════════════════════════════════════════════════════════
    # EVM / Ethereum-compatible methods
    # ═══════════════════════════════════════════════════════════════════

    def eth_chain_id(self) -> str:
        """Returns chain ID as hex string (e.g. '0x19FAFB7' = 27272727)."""
        return self.call("eth_chainId")

    def net_version(self) -> str:
        """Returns the network version string."""
        return self.call("net_version")

    def eth_block_number(self) -> str:
        """Returns the latest block number as a hex string."""
        return self.call("eth_blockNumber")

    def block_number(self) -> int:
        """Returns the latest block number as an integer."""
        return int(self.eth_block_number(), 16)

    def eth_get_balance(self, address: str, tag: str = "latest") -> str:
        """Returns the PECU balance as a hex string."""
        return self.call("eth_getBalance", [address, tag])

    def get_transaction_count(self, address: str, tag: str = "latest") -> int:
        """Returns the nonce (transaction count) for an address."""
        return int(self.call("eth_getTransactionCount", [address, tag]), 16)

    def get_block_by_number(
        self, block_number: int | str = "latest", full: bool = False
    ) -> dict | None:
        """Returns a block by number or 'latest'."""
        if isinstance(block_number, int):
            tag = hex(block_number)
        else:
            tag = block_number
        return self.call("eth_getBlockByNumber", [tag, full])

    def get_block_by_hash(self, block_hash: str, full: bool = False) -> dict | None:
        """Returns a block by hash."""
        return self.call("eth_getBlockByHash", [block_hash, full])

    def get_transaction_by_hash(self, tx_hash: str) -> dict | None:
        """Returns a transaction by hash."""
        return self.call("eth_getTransactionByHash", [tx_hash])

    def gas_price(self) -> str:
        """Returns the current gas price as hex."""
        return self.call("eth_gasPrice")

    def syncing(self) -> bool:
        """Returns whether the node is syncing."""
        return self.call("eth_syncing")

    def client_version(self) -> str:
        """Returns the node client version string."""
        return self.call("web3_clientVersion")

    # ═══════════════════════════════════════════════════════════════════
    # ERC-20 token methods
    # ═══════════════════════════════════════════════════════════════════

    def erc20_balance_of(self, contract: str, address: str) -> int:
        """Returns the token balance for an address as an integer."""
        return int(self.call("erc20_balanceOf", [contract, address]))

    def erc20_transfer(
        self, contract: str, from_addr: str, to_addr: str, amount: int
    ) -> bool:
        """Transfers tokens from one address to another."""
        return self.call("erc20_transfer", [contract, from_addr, to_addr, str(amount)])

    def erc20_approve(
        self, contract: str, owner: str, spender: str, amount: int
    ) -> bool:
        """Approves a spender to transfer up to amount tokens."""
        return self.call("erc20_approve", [contract, owner, spender, str(amount)])

    def erc20_allowance(self, contract: str, owner: str, spender: str) -> int:
        """Returns the allowance for a spender."""
        return int(self.call("erc20_allowance", [contract, owner, spender]))

    def erc20_transfer_from(
        self,
        contract: str,
        spender: str,
        from_addr: str,
        to_addr: str,
        amount: int,
    ) -> bool:
        """Transfers tokens on behalf of owner (requires prior approval)."""
        return self.call(
            "erc20_transferFrom", [contract, spender, from_addr, to_addr, str(amount)]
        )

    def erc20_total_supply(self, contract: str) -> int:
        """Returns the total token supply as an integer."""
        return int(self.call("erc20_totalSupply", [contract]))

    # ═══════════════════════════════════════════════════════════════════
    # Pecu Novus native methods
    # ═══════════════════════════════════════════════════════════════════

    def get_network_info(self) -> dict:
        """Returns network info: consensus, TPS, protocols, chain ID."""
        return self.call("pecu_getNetworkInfo")

    def get_chain_stats(self) -> dict:
        """Returns chain statistics: block height, total txs, burned PECU."""
        return self.call("pecu_getChainStats")

    def send_transaction(
        self,
        from_addr: str,
        to_addr: str,
        amount: int,
        note: Optional[str] = None,
    ) -> dict:
        """
        Sends a PECU transaction.

        :param from_addr: Sender EVM address
        :param to_addr:   Receiver EVM address
        :param amount:    Amount in raw units (PECU × 10^15)
        :param note:      Optional on-chain note (permanent, public)
        """
        return self.call("pecu_sendTransaction", [from_addr, to_addr, str(amount), note])

    def get_balance(self, address: str) -> dict:
        """
        Returns balance info for an address.

        Returns dict with keys: address, balance_raw, balance_pecu, unit.
        """
        return self.call("pecu_getBalance", [address])

    def create_wallet(self) -> dict:
        """Creates a new Pecu wallet. Returns walletId, evmAddress, pecuAddress, publicKey."""
        return self.call("pecu_createWallet")

    def get_wallet(self, address: str) -> dict:
        """Returns wallet details for an existing address."""
        return self.call("pecu_getWallet", [address])

    def get_validators(self) -> list[dict]:
        """Returns all registered validators with stake, uptime, and selection weight."""
        return self.call("pecu_getValidators")

    def register_validator(self, address: str, stake: int) -> dict:
        """
        Registers a validator node.
        One validator per wallet address — enforced by the network.
        """
        return self.call("pecu_registerValidator", [address, str(stake)])

    def get_halving_schedule(self) -> dict:
        """Returns the official PECU halving schedule (2017–2057)."""
        return self.call("pecu_getHalvingSchedule")

    def get_vesting_schedule(self) -> list[dict]:
        """Returns the official PECU vesting/lockup schedule (2026–2034)."""
        return self.call("pecu_getVestingSchedule")

    def mine_block(self) -> dict:
        """Mines a new block from pending mempool transactions."""
        return self.call("pecu_mineBlock")

    def get_tokenomics(self) -> dict:
        """Returns full tokenomics summary: supply, fees, burn, halving."""
        return self.call("pecu_getTokenomics")

    # ═══════════════════════════════════════════════════════════════════
    # PNP16 token methods
    # ═══════════════════════════════════════════════════════════════════

    def deploy_token(
        self,
        name: str,
        symbol: str,
        decimals: int,
        initial_supply: int,
        creator: str,
        dak: str,
    ) -> dict:
        """
        Deploys a new PNP16 / ERC-20 token.

        :param dak: Development Access Key — required for token deployment.
        """
        return self.call(
            "pnp16_deployToken",
            [name, symbol, decimals, str(initial_supply), creator, dak],
        )

    def list_tokens(self) -> list[dict]:
        """Returns all deployed tokens on the network."""
        return self.call("pnp16_listTokens")

    def get_token(self, contract_address: str) -> dict:
        """Returns details for a specific token contract."""
        return self.call("pnp16_getToken", [contract_address])

    def mint_tokens(self, contract: str, to_addr: str, amount: int) -> dict:
        """Mints new tokens to a recipient address."""
        return self.call("pnp16_mint", [contract, to_addr, str(amount)])

    def burn_tokens(self, contract: str, from_addr: str, amount: int) -> dict:
        """Burns tokens from an address, reducing total supply."""
        return self.call("pnp16_burn", [contract, from_addr, str(amount)])

    def transfer_tokens(
        self, contract: str, from_addr: str, to_addr: str, amount: int
    ) -> bool:
        """Transfers PNP16 tokens between addresses."""
        return self.call("pnp16_transfer", [contract, from_addr, to_addr, str(amount)])

    # ═══════════════════════════════════════════════════════════════════
    # Escrow / MVault methods
    # ═══════════════════════════════════════════════════════════════════

    def create_escrow(
        self,
        sender: str,
        receiver: str,
        amount: int,
        release_date: int,
        note: Optional[str] = None,
        agreement: Optional[str] = None,
    ) -> dict:
        """
        Creates a new MVault escrow contract.

        :param release_date: Unix timestamp when funds auto-release.
        :param note:         Optional public on-chain note.
        :param agreement:    Optional agreement details string.
        """
        return self.call(
            "escrow_create",
            [sender, receiver, str(amount), release_date, note, agreement],
        )

    def release_escrow(self, escrow_id: str, early: bool = False) -> dict:
        """
        Releases an escrow.

        :param early: True for sender early-release, False for auto-check date.
        """
        return self.call("escrow_release", [escrow_id, early])

    def cancel_escrow(self, escrow_id: str) -> dict:
        """Cancels an escrow (sender only, before release date)."""
        return self.call("escrow_cancel", [escrow_id])

    def get_escrow(self, escrow_id: str) -> dict:
        """Returns escrow contract details by ID."""
        return self.call("escrow_get", [escrow_id])

    def list_escrows(self, address: str) -> list[dict]:
        """Lists all pending escrows for an address (as sender or receiver)."""
        return self.call("escrow_listByAddress", [address])

    # ═══════════════════════════════════════════════════════════════════
    # Transfer Card methods
    # ═══════════════════════════════════════════════════════════════════

    def create_transfer_card(
        self,
        issuer: str,
        amount: int,
        token_contract: Optional[str],
        expires_at: Optional[int],
        use_case: str,
    ) -> dict:
        """
        Creates a Transfer Card — a redeemable digital asset voucher.

        :param use_case: One of EventGiveaway, GiftingDigitalAssets,
                         TokenLaunch, MarketingCampaign, or a custom string.
        """
        return self.call(
            "transfercard_create",
            [issuer, str(amount), token_contract, expires_at, use_case],
        )

    def redeem_transfer_card(self, redemption_key: str, redeemer: str) -> dict:
        """Redeems a Transfer Card using its unique redemption key."""
        return self.call("transfercard_redeem", [redemption_key, redeemer])

    # ═══════════════════════════════════════════════════════════════════
    # Cold Storage System (CSS)
    # ═══════════════════════════════════════════════════════════════════

    def move_to_cold_storage(self, address: str, amount: int) -> dict:
        """
        Moves PECU offline to cold storage.
        Returns a unique ``storageKey`` needed to redeem later.
        """
        return self.call("css_moveToColdStorage", [address, str(amount)])

    def redeem_cold_storage(self, address: str, storage_key: str) -> dict:
        """Redeems cold storage assets back to the wallet."""
        return self.call("css_redeemColdStorage", [address, storage_key])

    # ═══════════════════════════════════════════════════════════════════
    # General Access Key (GAK)
    # ═══════════════════════════════════════════════════════════════════

    def gak_connect(
        self, address: str, app_id: str, ttl_seconds: Optional[int] = None
    ) -> dict:
        """Connects a wallet to an application via a General Access Key."""
        return self.call("gak_connect", [address, app_id, ttl_seconds])

    def gak_disconnect(self, address: str, app_id: str) -> dict:
        """Disconnects a wallet from an application."""
        return self.call("gak_disconnect", [address, app_id])

    # ═══════════════════════════════════════════════════════════════════
    # Development Access Key (DAK)
    # ═══════════════════════════════════════════════════════════════════

    def dak_register(self, developer_name: str, email: str) -> dict:
        """
        Registers a new Development Access Key.
        Call ``dak_verify_kyc`` after to activate.
        """
        return self.call("dak_register", [developer_name, email])

    def dak_verify_kyc(self, dak_id: str) -> dict:
        """Marks a DAK as KYC-verified and activates it."""
        return self.call("dak_verifyKyc", [dak_id])

    # ═══════════════════════════════════════════════════════════════════
    # Conversion helpers
    # ═══════════════════════════════════════════════════════════════════

    @staticmethod
    def to_raw(pecu: int | float | str | Decimal) -> int:
        """
        Converts a PECU display amount to raw integer units.

        PECU has 15 decimal places, so 1 PECU = 1_000_000_000_000_000 raw.

        >>> PecuClient.to_raw(1)
        1000000000000000
        >>> PecuClient.to_raw("0.5")
        500000000000000
        """
        d = Decimal(str(pecu))
        return int(d * Decimal(PECU_UNIT))

    @staticmethod
    def from_raw(raw: int) -> Decimal:
        """
        Converts raw integer units to a PECU Decimal value.

        >>> PecuClient.from_raw(1_000_000_000_000_000)
        Decimal('1')
        """
        return Decimal(raw) / Decimal(PECU_UNIT)

    def __repr__(self) -> str:
        return f"PecuClient(rpc_url={self.rpc_url!r})"
