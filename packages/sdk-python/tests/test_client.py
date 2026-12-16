# SPDX-License-Identifier: Apache-2.0
# Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

"""Tests for PecuClient — uses unittest.mock, no real network calls."""

from __future__ import annotations

import json
import unittest
from decimal import Decimal
from unittest.mock import MagicMock, patch

from pecu_sdk import PecuClient, PecuRpcError


def make_response(result=None, error=None):
    """Build a mock urlopen return value that acts as a context manager."""
    payload = {"jsonrpc": "2.0", "id": 1}
    if error:
        payload["error"] = error
    else:
        payload["result"] = result

    mock = MagicMock()
    mock.__enter__ = lambda s: s
    mock.__exit__ = MagicMock(return_value=False)
    mock.read.return_value = json.dumps(payload).encode()
    return mock


def mock_rpc(result):
    """Patch pecu_sdk.client.urlopen to return result."""
    return patch("pecu_sdk.client.urlopen", return_value=make_response(result))


def mock_rpc_error(code, message):
    """Patch pecu_sdk.client.urlopen to return an RPC error."""
    return patch(
        "pecu_sdk.client.urlopen",
        return_value=make_response(error={"code": code, "message": message}),
    )


def capture_rpc(result):
    """
    Return (patcher, captured_list).
    After the call, captured_list[0] is the decoded request body.
    """
    captured = []

    def fake_urlopen(req, timeout=None):
        captured.append(json.loads(req.data))
        return make_response(result)

    patcher = patch("pecu_sdk.client.urlopen", side_effect=fake_urlopen)
    return patcher, captured


# ─── Init ──────────────────────────────────────────────────────────────────


class TestInit(unittest.TestCase):
    def test_default_url(self):
        c = PecuClient()
        self.assertEqual(c.rpc_url, "http://localhost:8545")

    def test_custom_url(self):
        c = PecuClient("http://node.pecunovus.com:9000")
        self.assertEqual(c.rpc_url, "http://node.pecunovus.com:9000")

    def test_repr(self):
        c = PecuClient()
        self.assertIn("PecuClient", repr(c))


# ─── EVM methods ───────────────────────────────────────────────────────────


class TestEvmMethods(unittest.TestCase):
    def setUp(self):
        self.client = PecuClient(retries=0)

    def test_eth_chain_id(self):
        with mock_rpc("0x19FAFB7"):
            self.assertEqual(self.client.eth_chain_id(), "0x19FAFB7")

    def test_block_number_as_int(self):
        with mock_rpc("0xa"):
            self.assertEqual(self.client.block_number(), 10)

    def test_block_number_hex_16(self):
        with mock_rpc("0x10"):
            self.assertEqual(self.client.block_number(), 16)

    def test_net_version(self):
        with mock_rpc("27272727"):
            self.assertEqual(self.client.net_version(), "27272727")

    def test_syncing_false(self):
        with mock_rpc(False):
            self.assertFalse(self.client.syncing())

    def test_client_version(self):
        with mock_rpc("PecuNovus/v2.0.0-rust/Pecu3.0Themis"):
            v = self.client.client_version()
            self.assertIn("PecuNovus", v)

    def test_gas_price(self):
        with mock_rpc("0x3B9ACA00"):
            self.assertEqual(self.client.gas_price(), "0x3B9ACA00")

    def test_get_transaction_count(self):
        with mock_rpc("0x5"):
            self.assertEqual(self.client.get_transaction_count("0xABC"), 5)

    def test_get_transaction_count_zero(self):
        with mock_rpc("0x0"):
            self.assertEqual(self.client.get_transaction_count("0xNew"), 0)

    def test_get_block_by_number_params(self):
        patcher, captured = capture_rpc({"number": "0x1", "hash": "0xabc"})
        with patcher:
            self.client.get_block_by_number("latest")
        self.assertEqual(captured[0]["method"], "eth_getBlockByNumber")
        self.assertEqual(captured[0]["params"][0], "latest")

    def test_get_block_by_hash_params(self):
        patcher, captured = capture_rpc({"number": "0x1"})
        with patcher:
            self.client.get_block_by_hash("0xdeadbeef")
        self.assertEqual(captured[0]["method"], "eth_getBlockByHash")
        self.assertEqual(captured[0]["params"][0], "0xdeadbeef")

    def test_get_transaction_by_hash(self):
        with mock_rpc({"hash": "0xabc", "from": "0xA", "to": "0xB"}):
            tx = self.client.get_transaction_by_hash("0xabc")
            self.assertEqual(tx["hash"], "0xabc")


# ─── ERC-20 methods ────────────────────────────────────────────────────────


class TestErc20Methods(unittest.TestCase):
    def setUp(self):
        self.client = PecuClient(retries=0)

    def test_balance_of_returns_int(self):
        with mock_rpc("1000000000000000"):
            self.assertEqual(
                self.client.erc20_balance_of("0xContract", "0xAlice"),
                1_000_000_000_000_000,
            )

    def test_total_supply_returns_int(self):
        with mock_rpc("1000000"):
            self.assertEqual(self.client.erc20_total_supply("0xContract"), 1_000_000)

    def test_allowance_returns_int(self):
        with mock_rpc("250"):
            self.assertEqual(
                self.client.erc20_allowance("0xC", "0xOwner", "0xSpender"), 250
            )

    def test_transfer_sends_string_amount(self):
        patcher, captured = capture_rpc(True)
        with patcher:
            self.client.erc20_transfer("0xC", "0xA", "0xB", 999)
        self.assertEqual(captured[0]["params"][3], "999")
        self.assertEqual(captured[0]["method"], "erc20_transfer")

    def test_approve_sends_string_amount(self):
        patcher, captured = capture_rpc(True)
        with patcher:
            self.client.erc20_approve("0xC", "0xOwner", "0xSpender", 1234)
        self.assertEqual(captured[0]["params"][3], "1234")

    def test_transfer_from_sends_string_amount(self):
        patcher, captured = capture_rpc(True)
        with patcher:
            self.client.erc20_transfer_from("0xC", "0xSpender", "0xFrom", "0xTo", 777)
        self.assertEqual(captured[0]["params"][4], "777")
        self.assertEqual(captured[0]["method"], "erc20_transferFrom")


# ─── Pecu native methods ────────────────────────────────────────────────────


class TestPecuNativeMethods(unittest.TestCase):
    def setUp(self):
        self.client = PecuClient(retries=0)

    def test_get_network_info(self):
        with mock_rpc({"network": "Pecu Novus Mainnet", "chainId": 27272727}):
            info = self.client.get_network_info()
            self.assertEqual(info["chainId"], 27272727)

    def test_get_chain_stats(self):
        with mock_rpc({"block_height": 42, "total_transactions": 100}):
            stats = self.client.get_chain_stats()
            self.assertEqual(stats["block_height"], 42)

    def test_create_wallet(self):
        with mock_rpc({"walletId": "w1", "evmAddress": "0x123", "pecuAddress": "5Hu"}):
            wallet = self.client.create_wallet()
            self.assertEqual(wallet["evmAddress"], "0x123")

    def test_get_wallet(self):
        with mock_rpc({"walletId": "w1", "balance": "5000"}):
            w = self.client.get_wallet("0x123")
            self.assertEqual(w["balance"], "5000")

    def test_get_balance(self):
        with mock_rpc({"address": "0xA", "balance_pecu": "10.0", "unit": "PECU"}):
            bal = self.client.get_balance("0xA")
            self.assertEqual(bal["unit"], "PECU")

    def test_send_transaction_string_amount(self):
        patcher, captured = capture_rpc({"txHash": "0xhash", "status": "pending"})
        with patcher:
            self.client.send_transaction("0xA", "0xB", 5000)
        self.assertEqual(captured[0]["params"][2], "5000")
        self.assertEqual(captured[0]["method"], "pecu_sendTransaction")

    def test_send_transaction_with_note(self):
        patcher, captured = capture_rpc({"txHash": "0xhash"})
        with patcher:
            self.client.send_transaction("0xA", "0xB", 1000, note="payment")
        self.assertEqual(captured[0]["params"][3], "payment")

    def test_register_validator_string_stake(self):
        patcher, captured = capture_rpc({"nodeId": "n1", "status": "registered"})
        with patcher:
            self.client.register_validator("0xVal", 2000)
        self.assertEqual(captured[0]["params"][1], "2000")

    def test_get_validators(self):
        with mock_rpc([{"nodeId": "n1", "walletAddress": "0xV"}]):
            validators = self.client.get_validators()
            self.assertEqual(len(validators), 1)
            self.assertEqual(validators[0]["nodeId"], "n1")

    def test_mine_block(self):
        with mock_rpc({"blockHash": "0xblock", "height": 5, "txCount": 2}):
            result = self.client.mine_block()
            self.assertEqual(result["height"], 5)

    def test_get_halving_schedule(self):
        with mock_rpc({"schedule": [{"year": 2027, "maxAnnualRewardPecu": 10000000}]}):
            schedule = self.client.get_halving_schedule()
            self.assertEqual(schedule["schedule"][0]["year"], 2027)

    def test_get_tokenomics(self):
        with mock_rpc({"maxSupply": "1,000,000,000 PECU", "gasFeeRate": "0.0025%"}):
            tok = self.client.get_tokenomics()
            self.assertIn("PECU", tok["maxSupply"])


# ─── PNP16 token methods ────────────────────────────────────────────────────


class TestTokenMethods(unittest.TestCase):
    def setUp(self):
        self.client = PecuClient(retries=0)

    def test_deploy_token_string_supply(self):
        patcher, captured = capture_rpc({"contractAddress": "0xToken"})
        with patcher:
            self.client.deploy_token("Gold", "GLD", 18, 1_000_000, "0xC", "DAK")
        self.assertEqual(captured[0]["params"][3], "1000000")
        self.assertEqual(captured[0]["method"], "pnp16_deployToken")

    def test_deploy_token_name_symbol(self):
        patcher, captured = capture_rpc({"contractAddress": "0xT"})
        with patcher:
            self.client.deploy_token("PecuGold", "PGLD", 18, 1000, "0xC", "DAK")
        self.assertEqual(captured[0]["params"][0], "PecuGold")
        self.assertEqual(captured[0]["params"][1], "PGLD")

    def test_list_tokens(self):
        with mock_rpc([{"contractAddress": "0xT", "symbol": "GLD"}]):
            tokens = self.client.list_tokens()
            self.assertEqual(len(tokens), 1)

    def test_get_token(self):
        with mock_rpc({"contractAddress": "0xT", "name": "Gold", "symbol": "GLD"}):
            t = self.client.get_token("0xT")
            self.assertEqual(t["symbol"], "GLD")

    def test_mint_tokens_string_amount(self):
        patcher, captured = capture_rpc({"success": True, "newSupply": "2000000"})
        with patcher:
            self.client.mint_tokens("0xC", "0xTo", 500)
        self.assertEqual(captured[0]["params"][2], "500")
        self.assertEqual(captured[0]["method"], "pnp16_mint")

    def test_burn_tokens_string_amount(self):
        patcher, captured = capture_rpc({"success": True, "newSupply": "500000"})
        with patcher:
            self.client.burn_tokens("0xC", "0xFrom", 100)
        self.assertEqual(captured[0]["params"][2], "100")
        self.assertEqual(captured[0]["method"], "pnp16_burn")

    def test_transfer_tokens_string_amount(self):
        patcher, captured = capture_rpc(True)
        with patcher:
            self.client.transfer_tokens("0xC", "0xA", "0xB", 300)
        self.assertEqual(captured[0]["params"][3], "300")


# ─── Escrow / MVault methods ────────────────────────────────────────────────


class TestEscrowMethods(unittest.TestCase):
    def setUp(self):
        self.client = PecuClient(retries=0)

    def test_create_escrow_string_amount(self):
        patcher, captured = capture_rpc({"escrowId": "esc1", "status": "locked"})
        with patcher:
            self.client.create_escrow("0xA", "0xB", 10_000, 9_999_999_999)
        self.assertEqual(captured[0]["params"][2], "10000")
        self.assertEqual(captured[0]["method"], "escrow_create")

    def test_create_escrow_with_note(self):
        patcher, captured = capture_rpc({"escrowId": "esc2"})
        with patcher:
            self.client.create_escrow("0xA", "0xB", 5000, 1735689600, note="deposit")
        self.assertEqual(captured[0]["params"][4], "deposit")

    def test_release_escrow_early_true(self):
        patcher, captured = capture_rpc({"released": True})
        with patcher:
            self.client.release_escrow("esc1", early=True)
        self.assertTrue(captured[0]["params"][1])

    def test_release_escrow_early_false(self):
        patcher, captured = capture_rpc({"released": False})
        with patcher:
            self.client.release_escrow("esc1", early=False)
        self.assertFalse(captured[0]["params"][1])

    def test_cancel_escrow(self):
        patcher, captured = capture_rpc({"canceled": True})
        with patcher:
            self.client.cancel_escrow("esc1")
        self.assertEqual(captured[0]["method"], "escrow_cancel")
        self.assertEqual(captured[0]["params"][0], "esc1")

    def test_get_escrow(self):
        with mock_rpc({"escrowId": "esc1", "status": "locked", "amount": "5000"}):
            e = self.client.get_escrow("esc1")
            self.assertEqual(e["escrowId"], "esc1")

    def test_list_escrows(self):
        with mock_rpc([{"escrowId": "esc1"}, {"escrowId": "esc2"}]):
            escrows = self.client.list_escrows("0xAlice")
            self.assertEqual(len(escrows), 2)


# ─── Transfer Cards ─────────────────────────────────────────────────────────


class TestTransferCards(unittest.TestCase):
    def setUp(self):
        self.client = PecuClient(retries=0)

    def test_create_card_string_amount(self):
        patcher, captured = capture_rpc({"cardId": "c1", "redemptionKey": "key123"})
        with patcher:
            self.client.create_transfer_card(
                "0xIssuer", 1000, None, None, "EventGiveaway"
            )
        self.assertEqual(captured[0]["params"][1], "1000")
        self.assertEqual(captured[0]["method"], "transfercard_create")

    def test_create_card_use_case(self):
        patcher, captured = capture_rpc({"cardId": "c1"})
        with patcher:
            self.client.create_transfer_card("0xI", 500, None, None, "TokenLaunch")
        self.assertEqual(captured[0]["params"][4], "TokenLaunch")

    def test_redeem_card(self):
        patcher, captured = capture_rpc({"redeemed": True, "amount": "1000"})
        with patcher:
            result = self.client.redeem_transfer_card("key123", "0xAttendee")
        self.assertEqual(captured[0]["params"][0], "key123")
        self.assertEqual(captured[0]["params"][1], "0xAttendee")
        self.assertEqual(captured[0]["method"], "transfercard_redeem")


# ─── Cold Storage ───────────────────────────────────────────────────────────


class TestColdStorage(unittest.TestCase):
    def setUp(self):
        self.client = PecuClient(retries=0)

    def test_move_to_cold_storage_string_amount(self):
        patcher, captured = capture_rpc({"storageKey": "CSS_abc", "amount": "100"})
        with patcher:
            result = self.client.move_to_cold_storage("0xAlice", 100)
        self.assertEqual(captured[0]["params"][1], "100")
        self.assertEqual(captured[0]["method"], "css_moveToColdStorage")

    def test_redeem_cold_storage(self):
        patcher, captured = capture_rpc({"redeemed": True})
        with patcher:
            self.client.redeem_cold_storage("0xAlice", "CSS_abc")
        self.assertEqual(captured[0]["params"][1], "CSS_abc")
        self.assertEqual(captured[0]["method"], "css_redeemColdStorage")


# ─── Access Keys ────────────────────────────────────────────────────────────


class TestAccessKeys(unittest.TestCase):
    def setUp(self):
        self.client = PecuClient(retries=0)

    def test_gak_connect(self):
        patcher, captured = capture_rpc({"keyId": "gak1", "connected": True})
        with patcher:
            self.client.gak_connect("0xAlice", "HootDex", ttl_seconds=3600)
        self.assertEqual(captured[0]["params"][1], "HootDex")
        self.assertEqual(captured[0]["params"][2], 3600)

    def test_gak_connect_no_ttl(self):
        patcher, captured = capture_rpc({"keyId": "gak1"})
        with patcher:
            self.client.gak_connect("0xAlice", "HootDex")
        self.assertIsNone(captured[0]["params"][2])

    def test_gak_disconnect(self):
        patcher, captured = capture_rpc({"disconnected": True})
        with patcher:
            self.client.gak_disconnect("0xAlice", "HootDex")
        self.assertEqual(captured[0]["method"], "gak_disconnect")

    def test_dak_register(self):
        patcher, captured = capture_rpc({"dakId": "dak1", "isKycVerified": False})
        with patcher:
            result = self.client.dak_register("Alice Dev", "alice@dev.com")
        self.assertEqual(captured[0]["params"][0], "Alice Dev")
        self.assertEqual(captured[0]["params"][1], "alice@dev.com")

    def test_dak_verify_kyc(self):
        patcher, captured = capture_rpc({"dakId": "dak1", "isActive": True})
        with patcher:
            result = self.client.dak_verify_kyc("dak1")
        self.assertEqual(captured[0]["method"], "dak_verifyKyc")
        self.assertEqual(captured[0]["params"][0], "dak1")


# ─── Error handling ─────────────────────────────────────────────────────────


class TestErrorHandling(unittest.TestCase):
    def setUp(self):
        self.client = PecuClient(retries=0)

    def test_raises_pecu_rpc_error(self):
        with mock_rpc_error(-32602, "Token not found"):
            with self.assertRaises(PecuRpcError) as ctx:
                self.client.get_token("0xBad")
        self.assertEqual(ctx.exception.code, -32602)
        self.assertEqual(ctx.exception.method, "pnp16_getToken")

    def test_rpc_error_not_retried(self):
        call_count = [0]

        def fake_urlopen(req, timeout=None):
            call_count[0] += 1
            return make_response(
                error={"code": -32000, "message": "Insufficient balance"}
            )

        client = PecuClient(retries=3)
        with patch("pecu_sdk.client.urlopen", side_effect=fake_urlopen):
            with self.assertRaises(PecuRpcError):
                client.send_transaction("0xBroke", "0xB", 1)

        # RPC errors must NOT be retried
        self.assertEqual(call_count[0], 1)

    def test_rpc_error_message(self):
        with mock_rpc_error(-32000, "Insufficient balance"):
            try:
                self.client.send_transaction("0xA", "0xB", 99999)
            except PecuRpcError as e:
                self.assertIn("Insufficient balance", str(e))
                self.assertIn("pecu_sendTransaction", str(e))

    def test_rpc_error_code_preserved(self):
        with mock_rpc_error(-32601, "Method not found"):
            try:
                self.client.call("nonexistent_method")
            except PecuRpcError as e:
                self.assertEqual(e.code, -32601)


# ─── Conversion helpers ─────────────────────────────────────────────────────


class TestConversionHelpers(unittest.TestCase):
    def test_to_raw_int_one(self):
        self.assertEqual(PecuClient.to_raw(1), 1_000_000_000_000_000)

    def test_to_raw_int_zero(self):
        self.assertEqual(PecuClient.to_raw(0), 0)

    def test_to_raw_float_half(self):
        self.assertEqual(PecuClient.to_raw(0.5), 500_000_000_000_000)

    def test_to_raw_float_large(self):
        self.assertEqual(PecuClient.to_raw(1000.0), 1_000_000_000_000_000_000)

    def test_to_raw_string(self):
        self.assertEqual(PecuClient.to_raw("2.5"), 2_500_000_000_000_000)

    def test_to_raw_decimal(self):
        self.assertEqual(PecuClient.to_raw(Decimal("0.001")), 1_000_000_000_000)

    def test_from_raw_one(self):
        self.assertEqual(PecuClient.from_raw(1_000_000_000_000_000), Decimal("1"))

    def test_from_raw_zero(self):
        self.assertEqual(PecuClient.from_raw(0), Decimal("0"))

    def test_from_raw_fraction(self):
        self.assertEqual(PecuClient.from_raw(500_000_000_000_000), Decimal("0.5"))

    def test_roundtrip_whole(self):
        raw = PecuClient.to_raw("100")
        self.assertEqual(PecuClient.from_raw(raw), Decimal("100"))

    def test_roundtrip_fraction(self):
        raw = PecuClient.to_raw("123.456")
        self.assertEqual(PecuClient.from_raw(raw), Decimal("123.456"))

    def test_to_raw_large_integer(self):
        # 1 million PECU
        self.assertEqual(
            PecuClient.to_raw(1_000_000),
            1_000_000_000_000_000_000_000,
        )


if __name__ == "__main__":
    unittest.main()
