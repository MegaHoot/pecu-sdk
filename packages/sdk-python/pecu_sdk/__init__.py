# SPDX-License-Identifier: Apache-2.0
# Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

"""
pecu-sdk — Official Pecu Novus Python SDK

Quick start::

    from pecu_sdk import PecuClient

    client = PecuClient("http://localhost:8545")
    info   = client.get_network_info()
    wallet = client.create_wallet()
    bal    = client.get_balance(wallet["evmAddress"])
"""

from .client import PECU_DECIMALS, PECU_UNIT, PecuClient, PecuRpcError

__all__ = ["PecuClient", "PecuRpcError", "PECU_DECIMALS", "PECU_UNIT"]
__version__ = "3.0.0"
