// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

package pecu_test

import (
	"context"
	"encoding/json"
	"math/big"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/MegaHoot/pecu-sdk-go/pecu"
)

// ─── Test helpers ────────────────────────────────────────────────────────────

func mockServer(t *testing.T, result interface{}) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"jsonrpc": "2.0",
			"result":  result,
			"id":      1,
		})
	}))
}

func mockServerError(t *testing.T, code int, message string) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"jsonrpc": "2.0",
			"error":   map[string]interface{}{"code": code, "message": message},
			"id":      1,
		})
	}))
}

func captureServer(t *testing.T, captured *map[string]interface{}, result interface{}) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		json.NewDecoder(r.Body).Decode(captured)
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"jsonrpc": "2.0",
			"result":  result,
			"id":      1,
		})
	}))
}

var ctx = context.Background()

// ─── Client construction ─────────────────────────────────────────────────────

func TestNewClient_DefaultURL(t *testing.T) {
	c := pecu.NewClient("")
	if c == nil {
		t.Fatal("expected non-nil client")
	}
}

func TestNewClient_CustomURL(t *testing.T) {
	c := pecu.NewClient("http://custom:9000")
	if c == nil {
		t.Fatal("expected non-nil client")
	}
}

// ─── EVM methods ─────────────────────────────────────────────────────────────

func TestEthChainID(t *testing.T) {
	srv := mockServer(t, "0x19FAFB7")
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	id, err := c.EthChainID(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if id != "0x19FAFB7" {
		t.Errorf("got %s, want 0x19FAFB7", id)
	}
}

func TestBlockNumber(t *testing.T) {
	srv := mockServer(t, "0xa")
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	n, err := c.BlockNumber(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if n != 10 {
		t.Errorf("got %d, want 10", n)
	}
}

func TestGetTransactionCount(t *testing.T) {
	srv := mockServer(t, "0x5")
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	n, err := c.GetTransactionCount(ctx, "0xABC", "latest")
	if err != nil {
		t.Fatal(err)
	}
	if n != 5 {
		t.Errorf("got %d, want 5", n)
	}
}

func TestSyncing(t *testing.T) {
	srv := mockServer(t, false)
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	syncing, err := c.Syncing(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if syncing {
		t.Error("expected syncing=false")
	}
}

// ─── ERC-20 methods ──────────────────────────────────────────────────────────

func TestERC20BalanceOf(t *testing.T) {
	srv := mockServer(t, "1000000000000000")
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	bal, err := c.ERC20BalanceOf(ctx, "0xContract", "0xAlice")
	if err != nil {
		t.Fatal(err)
	}
	expected := big.NewInt(1_000_000_000_000_000)
	if bal.Cmp(expected) != 0 {
		t.Errorf("got %s, want %s", bal, expected)
	}
}

func TestERC20Transfer_SendsStringAmount(t *testing.T) {
	var captured map[string]interface{}
	srv := captureServer(t, &captured, true)
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	c.ERC20Transfer(ctx, "0xC", "0xA", "0xB", big.NewInt(999))

	params := captured["params"].([]interface{})
	if params[3] != "999" {
		t.Errorf("expected amount as string '999', got %v", params[3])
	}
}

func TestERC20Allowance(t *testing.T) {
	srv := mockServer(t, "500")
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	al, err := c.ERC20Allowance(ctx, "0xC", "0xOwner", "0xSpender")
	if err != nil {
		t.Fatal(err)
	}
	if al.Int64() != 500 {
		t.Errorf("got %d, want 500", al.Int64())
	}
}

// ─── Pecu native methods ──────────────────────────────────────────────────────

func TestGetNetworkInfo(t *testing.T) {
	srv := mockServer(t, map[string]interface{}{
		"network": "Pecu Novus Mainnet",
		"chainId": 27272727,
	})
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	info, err := c.GetNetworkInfo(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if info.ChainID != 27272727 {
		t.Errorf("got chainId %d, want 27272727", info.ChainID)
	}
}

func TestCreateWallet(t *testing.T) {
	srv := mockServer(t, map[string]interface{}{
		"walletId":    "w1",
		"evmAddress":  "0x123",
		"pecuAddress": "5Hu",
	})
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	wallet, err := c.CreateWallet(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if wallet.EvmAddress != "0x123" {
		t.Errorf("got %s, want 0x123", wallet.EvmAddress)
	}
}

func TestSendTransaction_SendsStringAmount(t *testing.T) {
	var captured map[string]interface{}
	srv := captureServer(t, &captured, map[string]interface{}{"txHash": "0xhash", "status": "pending"})
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	c.SendTransaction(ctx, "0xA", "0xB", big.NewInt(5000), "")

	params := captured["params"].([]interface{})
	if params[2] != "5000" {
		t.Errorf("expected amount string '5000', got %v", params[2])
	}
}

// ─── Token methods ────────────────────────────────────────────────────────────

func TestDeployToken_SendsStringSupply(t *testing.T) {
	var captured map[string]interface{}
	srv := captureServer(t, &captured, map[string]interface{}{"contractAddress": "0xToken"})
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	c.DeployToken(ctx, "Gold", "GLD", 18, big.NewInt(1_000_000), "0xCreator", "DAK_001")

	params := captured["params"].([]interface{})
	if params[3] != "1000000" {
		t.Errorf("expected supply string '1000000', got %v", params[3])
	}
}

func TestMintTokens_SendsStringAmount(t *testing.T) {
	var captured map[string]interface{}
	srv := captureServer(t, &captured, map[string]interface{}{"success": true})
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	c.MintTokens(ctx, "0xC", "0xTo", big.NewInt(500))

	params := captured["params"].([]interface{})
	if params[2] != "500" {
		t.Errorf("expected '500', got %v", params[2])
	}
}

// ─── Escrow methods ───────────────────────────────────────────────────────────

func TestCreateEscrow_SendsStringAmount(t *testing.T) {
	var captured map[string]interface{}
	srv := captureServer(t, &captured, map[string]interface{}{"escrowId": "esc1"})
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	c.CreateEscrow(ctx, "0xA", "0xB", big.NewInt(10_000), 9_999_999_999, "", "")

	params := captured["params"].([]interface{})
	if params[2] != "10000" {
		t.Errorf("expected '10000', got %v", params[2])
	}
}

func TestReleaseEscrow_EarlyFlag(t *testing.T) {
	var captured map[string]interface{}
	srv := captureServer(t, &captured, map[string]interface{}{"released": true})
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	c.ReleaseEscrow(ctx, "esc1", true)

	params := captured["params"].([]interface{})
	if params[1] != true {
		t.Errorf("expected early=true, got %v", params[1])
	}
}

// ─── Error handling ───────────────────────────────────────────────────────────

func TestRPCError_IsReturned(t *testing.T) {
	srv := mockServerError(t, -32602, "Token not found")
	defer srv.Close()

	c := pecu.NewClient(srv.URL)
	_, err := c.GetToken(ctx, "0xBad")
	if err == nil {
		t.Fatal("expected error, got nil")
	}

	rpcErr, ok := err.(*pecu.RPCError)
	if !ok {
		t.Fatalf("expected *pecu.RPCError, got %T", err)
	}
	if rpcErr.Code != -32602 {
		t.Errorf("got code %d, want -32602", rpcErr.Code)
	}
}

// ─── Conversion helpers ───────────────────────────────────────────────────────

func TestToRaw_OnePecu(t *testing.T) {
	raw := pecu.ToRaw(1.0)
	expected := big.NewInt(1_000_000_000_000_000)
	if raw.Cmp(expected) != 0 {
		t.Errorf("got %s, want %s", raw, expected)
	}
}

func TestToRaw_HalfPecu(t *testing.T) {
	raw := pecu.ToRaw(0.5)
	expected := big.NewInt(500_000_000_000_000)
	if raw.Cmp(expected) != 0 {
		t.Errorf("got %s, want %s", raw, expected)
	}
}

func TestFromRaw_OnePecu(t *testing.T) {
	f := pecu.FromRaw(big.NewInt(1_000_000_000_000_000))
	if f != 1.0 {
		t.Errorf("got %f, want 1.0", f)
	}
}

func TestFromRaw_Zero(t *testing.T) {
	f := pecu.FromRaw(big.NewInt(0))
	if f != 0.0 {
		t.Errorf("got %f, want 0.0", f)
	}
}
