// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

// Package pecu provides a Go client for the Pecu Novus JSON-RPC API.
//
// It covers all 45+ RPC methods across eth_*, erc20_*, pecu_*, pnp16_*,
// escrow_*, transfercard_*, css_*, gak_*, and dak_* namespaces.
//
// Usage:
//
//	client := pecu.NewClient("http://localhost:8545")
//	wallet, err := client.CreateWallet(ctx)
//	balance, err := client.GetBalance(ctx, wallet.EvmAddress)
package pecu

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"sync/atomic"
	"time"
)

// ─── Constants ──────────────────────────────────────────────────────────────

const (
	// DefaultRPCURL is the default node endpoint.
	DefaultRPCURL = "http://localhost:8545"

	// PecuDecimals is the number of decimal places for PECU (15).
	PecuDecimals = 15

	// ChainID is the Pecu Novus mainnet chain ID.
	ChainID = 27272727
)

var pecuUnit = new(big.Int).Exp(big.NewInt(10), big.NewInt(PecuDecimals), nil)

// ─── Errors ─────────────────────────────────────────────────────────────────

// RPCError represents a JSON-RPC error returned by the node.
type RPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Method  string `json:"-"`
}

func (e *RPCError) Error() string {
	return fmt.Sprintf("[%s] RPC error %d: %s", e.Method, e.Code, e.Message)
}

// ─── RPC wire types ──────────────────────────────────────────────────────────

type rpcRequest struct {
	JSONRPC string        `json:"jsonrpc"`
	Method  string        `json:"method"`
	Params  []interface{} `json:"params"`
	ID      uint64        `json:"id"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	Result  json.RawMessage `json:"result"`
	Error   *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
	ID uint64 `json:"id"`
}

// ─── Config ─────────────────────────────────────────────────────────────────

// Config holds options for the PecuClient.
type Config struct {
	// RPCURL is the node endpoint. Default: http://localhost:8545
	RPCURL string
	// Timeout for each HTTP request. Default: 10s
	Timeout time.Duration
	// Retries on network error. Default: 2
	Retries int
}

// ─── Client ─────────────────────────────────────────────────────────────────

// Client is the Pecu Novus JSON-RPC client.
type Client struct {
	rpcURL  string
	http    *http.Client
	retries int
	reqID   atomic.Uint64
}

// NewClient creates a new Client with default settings.
func NewClient(rpcURL string) *Client {
	return NewClientWithConfig(Config{RPCURL: rpcURL})
}

// NewClientWithConfig creates a new Client with custom settings.
func NewClientWithConfig(cfg Config) *Client {
	if cfg.RPCURL == "" {
		cfg.RPCURL = DefaultRPCURL
	}
	if cfg.Timeout == 0 {
		cfg.Timeout = 10 * time.Second
	}
	if cfg.Retries == 0 {
		cfg.Retries = 2
	}
	return &Client{
		rpcURL:  cfg.RPCURL,
		http:    &http.Client{Timeout: cfg.Timeout},
		retries: cfg.Retries,
	}
}

// Call makes a raw JSON-RPC call and unmarshals the result into out.
func (c *Client) Call(ctx context.Context, method string, out interface{}, params ...interface{}) error {
	id := c.reqID.Add(1)

	payload, err := json.Marshal(rpcRequest{
		JSONRPC: "2.0",
		Method:  method,
		Params:  params,
		ID:      id,
	})
	if err != nil {
		return fmt.Errorf("marshal request: %w", err)
	}

	var lastErr error
	for attempt := 0; attempt <= c.retries; attempt++ {
		lastErr = c.doRequest(ctx, method, payload, out)
		if lastErr == nil {
			return nil
		}
		if _, isRPC := lastErr.(*RPCError); isRPC {
			return lastErr // don't retry RPC errors
		}
		if attempt < c.retries {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(time.Duration(attempt+1) * 300 * time.Millisecond):
			}
		}
	}
	return lastErr
}

func (c *Client) doRequest(ctx context.Context, method string, payload []byte, out interface{}) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.rpcURL, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}

	var rpcResp rpcResponse
	if err := json.Unmarshal(body, &rpcResp); err != nil {
		return fmt.Errorf("unmarshal response: %w", err)
	}

	if rpcResp.Error != nil {
		return &RPCError{
			Code:    rpcResp.Error.Code,
			Message: rpcResp.Error.Message,
			Method:  method,
		}
	}

	if out != nil && rpcResp.Result != nil {
		return json.Unmarshal(rpcResp.Result, out)
	}
	return nil
}

// ═══════════════════════════════════════════════════════════════════════
// EVM / Ethereum-compatible methods
// ═══════════════════════════════════════════════════════════════════════

// EthChainID returns the chain ID as a hex string.
func (c *Client) EthChainID(ctx context.Context) (string, error) {
	var result string
	return result, c.Call(ctx, "eth_chainId", &result)
}

// NetVersion returns the network version string.
func (c *Client) NetVersion(ctx context.Context) (string, error) {
	var result string
	return result, c.Call(ctx, "net_version", &result)
}

// EthBlockNumber returns the latest block number as a hex string.
func (c *Client) EthBlockNumber(ctx context.Context) (string, error) {
	var result string
	return result, c.Call(ctx, "eth_blockNumber", &result)
}

// BlockNumber returns the latest block number as a uint64.
func (c *Client) BlockNumber(ctx context.Context) (uint64, error) {
	hex, err := c.EthBlockNumber(ctx)
	if err != nil {
		return 0, err
	}
	var n uint64
	_, err = fmt.Sscanf(hex, "0x%x", &n)
	return n, err
}

// EthGetBalance returns the raw PECU balance as a hex string.
func (c *Client) EthGetBalance(ctx context.Context, address, tag string) (string, error) {
	var result string
	return result, c.Call(ctx, "eth_getBalance", &result, address, tag)
}

// GetTransactionCount returns the nonce for an address.
func (c *Client) GetTransactionCount(ctx context.Context, address, tag string) (uint64, error) {
	var hex string
	if err := c.Call(ctx, "eth_getTransactionCount", &hex, address, tag); err != nil {
		return 0, err
	}
	var n uint64
	_, err := fmt.Sscanf(hex, "0x%x", &n)
	return n, err
}

// GetBlockByNumber returns a block by number tag (e.g. "latest", "0x1").
func (c *Client) GetBlockByNumber(ctx context.Context, tag string, full bool) (*Block, error) {
	var result Block
	if err := c.Call(ctx, "eth_getBlockByNumber", &result, tag, full); err != nil {
		return nil, err
	}
	return &result, nil
}

// GetBlockByHash returns a block by hash.
func (c *Client) GetBlockByHash(ctx context.Context, hash string, full bool) (*Block, error) {
	var result Block
	if err := c.Call(ctx, "eth_getBlockByHash", &result, hash, full); err != nil {
		return nil, err
	}
	return &result, nil
}

// GetTransactionByHash returns a transaction by hash.
func (c *Client) GetTransactionByHash(ctx context.Context, hash string) (*Transaction, error) {
	var result Transaction
	if err := c.Call(ctx, "eth_getTransactionByHash", &result, hash); err != nil {
		return nil, err
	}
	return &result, nil
}

// GasPrice returns the current gas price as a hex string.
func (c *Client) GasPrice(ctx context.Context) (string, error) {
	var result string
	return result, c.Call(ctx, "eth_gasPrice", &result)
}

// Syncing returns whether the node is syncing.
func (c *Client) Syncing(ctx context.Context) (bool, error) {
	var result bool
	return result, c.Call(ctx, "eth_syncing", &result)
}

// ClientVersion returns the node client version string.
func (c *Client) ClientVersion(ctx context.Context) (string, error) {
	var result string
	return result, c.Call(ctx, "web3_clientVersion", &result)
}

// ═══════════════════════════════════════════════════════════════════════
// ERC-20 token methods
// ═══════════════════════════════════════════════════════════════════════

// ERC20BalanceOf returns the token balance for an address.
func (c *Client) ERC20BalanceOf(ctx context.Context, contract, address string) (*big.Int, error) {
	var raw string
	if err := c.Call(ctx, "erc20_balanceOf", &raw, contract, address); err != nil {
		return nil, err
	}
	n := new(big.Int)
	n.SetString(raw, 10)
	return n, nil
}

// ERC20Transfer transfers tokens from one address to another.
func (c *Client) ERC20Transfer(ctx context.Context, contract, from, to string, amount *big.Int) (bool, error) {
	var result bool
	return result, c.Call(ctx, "erc20_transfer", &result, contract, from, to, amount.String())
}

// ERC20Approve approves a spender to transfer up to amount tokens.
func (c *Client) ERC20Approve(ctx context.Context, contract, owner, spender string, amount *big.Int) (bool, error) {
	var result bool
	return result, c.Call(ctx, "erc20_approve", &result, contract, owner, spender, amount.String())
}

// ERC20Allowance returns the allowance for a spender.
func (c *Client) ERC20Allowance(ctx context.Context, contract, owner, spender string) (*big.Int, error) {
	var raw string
	if err := c.Call(ctx, "erc20_allowance", &raw, contract, owner, spender); err != nil {
		return nil, err
	}
	n := new(big.Int)
	n.SetString(raw, 10)
	return n, nil
}

// ERC20TransferFrom transfers tokens on behalf of an owner.
func (c *Client) ERC20TransferFrom(ctx context.Context, contract, spender, from, to string, amount *big.Int) (bool, error) {
	var result bool
	return result, c.Call(ctx, "erc20_transferFrom", &result, contract, spender, from, to, amount.String())
}

// ERC20TotalSupply returns the total token supply.
func (c *Client) ERC20TotalSupply(ctx context.Context, contract string) (*big.Int, error) {
	var raw string
	if err := c.Call(ctx, "erc20_totalSupply", &raw, contract); err != nil {
		return nil, err
	}
	n := new(big.Int)
	n.SetString(raw, 10)
	return n, nil
}

// ═══════════════════════════════════════════════════════════════════════
// Pecu Novus native methods
// ═══════════════════════════════════════════════════════════════════════

// GetNetworkInfo returns network info including consensus, TPS, and protocols.
func (c *Client) GetNetworkInfo(ctx context.Context) (*NetworkInfo, error) {
	var result NetworkInfo
	return &result, c.Call(ctx, "pecu_getNetworkInfo", &result)
}

// GetChainStats returns chain statistics.
func (c *Client) GetChainStats(ctx context.Context) (*ChainStats, error) {
	var result ChainStats
	return &result, c.Call(ctx, "pecu_getChainStats", &result)
}

// SendTransaction sends a PECU transaction.
// amount is in raw units (PECU × 10^15).
func (c *Client) SendTransaction(ctx context.Context, from, to string, amount *big.Int, note string) (*TransactionReceipt, error) {
	var result TransactionReceipt
	var noteParam interface{} = nil
	if note != "" {
		noteParam = note
	}
	return &result, c.Call(ctx, "pecu_sendTransaction", &result, from, to, amount.String(), noteParam)
}

// GetBalance returns the PECU balance for an address.
func (c *Client) GetBalance(ctx context.Context, address string) (*Balance, error) {
	var result Balance
	return &result, c.Call(ctx, "pecu_getBalance", &result, address)
}

// CreateWallet creates a new Pecu wallet.
func (c *Client) CreateWallet(ctx context.Context) (*Wallet, error) {
	var result Wallet
	return &result, c.Call(ctx, "pecu_createWallet", &result)
}

// GetWallet returns wallet details for an existing address.
func (c *Client) GetWallet(ctx context.Context, address string) (*WalletInfo, error) {
	var result WalletInfo
	return &result, c.Call(ctx, "pecu_getWallet", &result, address)
}

// GetValidators returns all registered validators.
func (c *Client) GetValidators(ctx context.Context) ([]Validator, error) {
	var result []Validator
	return result, c.Call(ctx, "pecu_getValidators", &result)
}

// RegisterValidator registers a validator node.
func (c *Client) RegisterValidator(ctx context.Context, address string, stake *big.Int) (*ValidatorRegistration, error) {
	var result ValidatorRegistration
	return &result, c.Call(ctx, "pecu_registerValidator", &result, address, stake.String())
}

// GetHalvingSchedule returns the official PECU halving schedule.
func (c *Client) GetHalvingSchedule(ctx context.Context) (*HalvingSchedule, error) {
	var result HalvingSchedule
	return &result, c.Call(ctx, "pecu_getHalvingSchedule", &result)
}

// GetVestingSchedule returns the official PECU vesting/lockup schedule.
func (c *Client) GetVestingSchedule(ctx context.Context) ([]VestingEntry, error) {
	var result []VestingEntry
	return result, c.Call(ctx, "pecu_getVestingSchedule", &result)
}

// MineBlock mines a new block from pending mempool transactions.
func (c *Client) MineBlock(ctx context.Context) (*MinedBlock, error) {
	var result MinedBlock
	return &result, c.Call(ctx, "pecu_mineBlock", &result)
}

// GetTokenomics returns the full tokenomics summary.
func (c *Client) GetTokenomics(ctx context.Context) (*Tokenomics, error) {
	var result Tokenomics
	return &result, c.Call(ctx, "pecu_getTokenomics", &result)
}

// ═══════════════════════════════════════════════════════════════════════
// PNP16 token methods
// ═══════════════════════════════════════════════════════════════════════

// DeployToken deploys a new PNP16 / ERC-20 token. Requires a valid DAK.
func (c *Client) DeployToken(ctx context.Context, name, symbol string, decimals int, initialSupply *big.Int, creator, dak string) (*DeployedToken, error) {
	var result DeployedToken
	return &result, c.Call(ctx, "pnp16_deployToken", &result, name, symbol, decimals, initialSupply.String(), creator, dak)
}

// ListTokens returns all deployed tokens on the network.
func (c *Client) ListTokens(ctx context.Context) ([]TokenSummary, error) {
	var result []TokenSummary
	return result, c.Call(ctx, "pnp16_listTokens", &result)
}

// GetToken returns details for a specific token contract.
func (c *Client) GetToken(ctx context.Context, contractAddress string) (*TokenInfo, error) {
	var result TokenInfo
	return &result, c.Call(ctx, "pnp16_getToken", &result, contractAddress)
}

// MintTokens mints new tokens to a recipient address.
func (c *Client) MintTokens(ctx context.Context, contract, to string, amount *big.Int) (*MintResult, error) {
	var result MintResult
	return &result, c.Call(ctx, "pnp16_mint", &result, contract, to, amount.String())
}

// BurnTokens burns tokens from an address.
func (c *Client) BurnTokens(ctx context.Context, contract, from string, amount *big.Int) (*MintResult, error) {
	var result MintResult
	return &result, c.Call(ctx, "pnp16_burn", &result, contract, from, amount.String())
}

// TransferTokens transfers PNP16 tokens.
func (c *Client) TransferTokens(ctx context.Context, contract, from, to string, amount *big.Int) (bool, error) {
	var result bool
	return result, c.Call(ctx, "pnp16_transfer", &result, contract, from, to, amount.String())
}

// ═══════════════════════════════════════════════════════════════════════
// Escrow / MVault methods
// ═══════════════════════════════════════════════════════════════════════

// CreateEscrow creates a new MVault escrow contract.
func (c *Client) CreateEscrow(ctx context.Context, sender, receiver string, amount *big.Int, releaseDate int64, note, agreement string) (*EscrowContract, error) {
	var result EscrowContract
	var noteParam, agreementParam interface{}
	if note != "" {
		noteParam = note
	}
	if agreement != "" {
		agreementParam = agreement
	}
	return &result, c.Call(ctx, "escrow_create", &result, sender, receiver, amount.String(), releaseDate, noteParam, agreementParam)
}

// ReleaseEscrow releases an escrow. Set early=true for sender early-release.
func (c *Client) ReleaseEscrow(ctx context.Context, escrowID string, early bool) (*EscrowResult, error) {
	var result EscrowResult
	return &result, c.Call(ctx, "escrow_release", &result, escrowID, early)
}

// CancelEscrow cancels an escrow (sender only, before release date).
func (c *Client) CancelEscrow(ctx context.Context, escrowID string) (*EscrowResult, error) {
	var result EscrowResult
	return &result, c.Call(ctx, "escrow_cancel", &result, escrowID)
}

// GetEscrow returns escrow contract details by ID.
func (c *Client) GetEscrow(ctx context.Context, escrowID string) (*EscrowContract, error) {
	var result EscrowContract
	return &result, c.Call(ctx, "escrow_get", &result, escrowID)
}

// ListEscrows lists pending escrows for an address (as sender or receiver).
func (c *Client) ListEscrows(ctx context.Context, address string) ([]EscrowContract, error) {
	var result []EscrowContract
	return result, c.Call(ctx, "escrow_listByAddress", &result, address)
}

// ═══════════════════════════════════════════════════════════════════════
// Transfer Card methods
// ═══════════════════════════════════════════════════════════════════════

// CreateTransferCard creates a redeemable digital asset Transfer Card.
func (c *Client) CreateTransferCard(ctx context.Context, issuer string, amount *big.Int, tokenContract *string, expiresAt *int64, useCase string) (*TransferCard, error) {
	var result TransferCard
	var tokenParam, expiresParam interface{}
	if tokenContract != nil {
		tokenParam = *tokenContract
	}
	if expiresAt != nil {
		expiresParam = *expiresAt
	}
	return &result, c.Call(ctx, "transfercard_create", &result, issuer, amount.String(), tokenParam, expiresParam, useCase)
}

// RedeemTransferCard redeems a Transfer Card using its redemption key.
func (c *Client) RedeemTransferCard(ctx context.Context, redemptionKey, redeemer string) (*TransferCardRedemption, error) {
	var result TransferCardRedemption
	return &result, c.Call(ctx, "transfercard_redeem", &result, redemptionKey, redeemer)
}

// ═══════════════════════════════════════════════════════════════════════
// Cold Storage System (CSS)
// ═══════════════════════════════════════════════════════════════════════

// MoveToColdStorage moves PECU offline. Returns a unique storage key.
func (c *Client) MoveToColdStorage(ctx context.Context, address string, amount *big.Int) (*ColdStorageResult, error) {
	var result ColdStorageResult
	return &result, c.Call(ctx, "css_moveToColdStorage", &result, address, amount.String())
}

// RedeemColdStorage redeems cold storage assets back to the wallet.
func (c *Client) RedeemColdStorage(ctx context.Context, address, storageKey string) (bool, error) {
	var result struct {
		Redeemed bool `json:"redeemed"`
	}
	err := c.Call(ctx, "css_redeemColdStorage", &result, address, storageKey)
	return result.Redeemed, err
}

// ═══════════════════════════════════════════════════════════════════════
// General Access Key (GAK)
// ═══════════════════════════════════════════════════════════════════════

// GAKConnect connects a wallet to an application via a GAK session.
func (c *Client) GAKConnect(ctx context.Context, address, appID string, ttlSeconds *int) (*GAKSession, error) {
	var result GAKSession
	var ttlParam interface{}
	if ttlSeconds != nil {
		ttlParam = *ttlSeconds
	}
	return &result, c.Call(ctx, "gak_connect", &result, address, appID, ttlParam)
}

// GAKDisconnect disconnects a wallet from an application.
func (c *Client) GAKDisconnect(ctx context.Context, address, appID string) error {
	var result interface{}
	return c.Call(ctx, "gak_disconnect", &result, address, appID)
}

// ═══════════════════════════════════════════════════════════════════════
// Development Access Key (DAK)
// ═══════════════════════════════════════════════════════════════════════

// DAKRegister registers a new Development Access Key.
func (c *Client) DAKRegister(ctx context.Context, developerName, email string) (*DAKRegistration, error) {
	var result DAKRegistration
	return &result, c.Call(ctx, "dak_register", &result, developerName, email)
}

// DAKVerifyKYC activates a DAK after KYC verification.
func (c *Client) DAKVerifyKYC(ctx context.Context, dakID string) (*DAKRegistration, error) {
	var result DAKRegistration
	return &result, c.Call(ctx, "dak_verifyKyc", &result, dakID)
}

// ═══════════════════════════════════════════════════════════════════════
// Conversion helpers
// ═══════════════════════════════════════════════════════════════════════

// ToRaw converts a PECU float64 amount to raw big.Int units (PECU × 10^15).
func ToRaw(pecu float64) *big.Int {
	f := new(big.Float).SetFloat64(pecu)
	unit := new(big.Float).SetInt(pecuUnit)
	f.Mul(f, unit)
	result, _ := f.Int(nil)
	return result
}

// FromRaw converts raw big.Int units to a PECU float64.
func FromRaw(raw *big.Int) float64 {
	f := new(big.Float).SetInt(raw)
	unit := new(big.Float).SetInt(pecuUnit)
	f.Quo(f, unit)
	result, _ := f.Float64()
	return result
}
