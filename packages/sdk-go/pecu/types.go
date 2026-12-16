// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

package pecu

// ─── Network ────────────────────────────────────────────────────────────────

// NetworkInfo holds data returned by pecu_getNetworkInfo.
type NetworkInfo struct {
	Network       string   `json:"network"`
	Version       string   `json:"version"`
	ChainID       int      `json:"chainId"`
	Consensus     string   `json:"consensus"`
	TPS           string   `json:"tps"`
	MaxSupply     string   `json:"maxSupply"`
	CarbonNeutral bool     `json:"carbonNeutral"`
	EVMCompatible bool     `json:"evmCompatible"`
	Protocols     []string `json:"protocols"`
	Launched      string   `json:"launched"`
	Maintainer    string   `json:"maintainer"`
}

// ChainStats holds data returned by pecu_getChainStats.
type ChainStats struct {
	BlockHeight       uint64 `json:"block_height"`
	TotalTransactions uint64 `json:"total_transactions"`
	TotalBurned       string `json:"total_burned"`
	MempoolSize       uint64 `json:"mempool_size"`
	TotalAccounts     uint64 `json:"total_accounts"`
}

// ─── Block ───────────────────────────────────────────────────────────────────

// Block represents a Pecu Novus block (EVM-format response).
type Block struct {
	Number           string    `json:"number"`
	Hash             string    `json:"hash"`
	ParentHash       string    `json:"parentHash"`
	StateRoot        string    `json:"stateRoot"`
	TransactionsRoot string    `json:"transactionsRoot"`
	Miner            string    `json:"miner"`
	Timestamp        string    `json:"timestamp"`
	Transactions     []string  `json:"transactions"`
	GasUsed          string    `json:"gasUsed"`
	GasLimit         string    `json:"gasLimit"`
	ExtraData        string    `json:"extraData"`
	PoTProof         *PoTProof `json:"potProof,omitempty"`
}

// PoTProof holds the Proof of Time data embedded in a block header.
type PoTProof struct {
	Output        string `json:"output"`
	Delay         int    `json:"delay"`
	SequenceCount int    `json:"sequenceCount"`
}

// ─── Transaction ─────────────────────────────────────────────────────────────

// Transaction represents a Pecu Novus transaction (EVM-format response).
type Transaction struct {
	Hash              string  `json:"hash"`
	From              string  `json:"from"`
	To                string  `json:"to"`
	Value             string  `json:"value"`
	Gas               string  `json:"gas"`
	Nonce             string  `json:"nonce"`
	Input             string  `json:"input"`
	BlockNumber       *string `json:"blockNumber"`
	Timestamp         int64   `json:"timestamp"`
	Type              string  `json:"type"`
	Note              *string `json:"note"`
	IsEscrow          bool    `json:"isEscrow"`
	EscrowReleaseDate *int64  `json:"escrowReleaseDate"`
	SenderConfirmed   bool    `json:"senderConfirmed"`
	ReceiverConfirmed bool    `json:"receiverConfirmed"`
}

// TransactionReceipt is returned after submitting a transaction.
type TransactionReceipt struct {
	TxHash string `json:"txHash"`
	Status string `json:"status"`
}

// ─── Wallet ───────────────────────────────────────────────────────────────────

// Wallet is returned by pecu_createWallet.
type Wallet struct {
	WalletID    string `json:"walletId"`
	EvmAddress  string `json:"evmAddress"`
	PecuAddress string `json:"pecuAddress"`
	PublicKey   string `json:"publicKey"`
	CreatedAt   int64  `json:"createdAt"`
}

// WalletInfo is returned by pecu_getWallet.
type WalletInfo struct {
	WalletID        string  `json:"walletId"`
	EvmAddress      string  `json:"evmAddress"`
	PecuAddress     string  `json:"pecuAddress"`
	Balance         string  `json:"balance"`
	ValidatorNodeID *string `json:"validatorNodeId"`
	ColdStorageKeys int     `json:"coldStorageKeys"`
}

// Balance is returned by pecu_getBalance.
type Balance struct {
	Address     string `json:"address"`
	BalanceRaw  string `json:"balance_raw"`
	BalancePecu string `json:"balance_pecu"`
	Unit        string `json:"unit"`
}

// ─── Validator ────────────────────────────────────────────────────────────────

// Validator represents a registered validator node.
type Validator struct {
	NodeID             string  `json:"nodeId"`
	WalletAddress      string  `json:"walletAddress"`
	Stake              string  `json:"stake"`
	UptimeSeconds      uint64  `json:"uptimeSeconds"`
	BlocksValidated    uint64  `json:"blocksValidated"`
	IsOnline           bool    `json:"isOnline"`
	IsLead             bool    `json:"isLead"`
	TotalRewardsEarned string  `json:"totalRewardsEarned"`
	SelectionWeight    float64 `json:"selectionWeight"`
}

// ValidatorRegistration is returned by pecu_registerValidator.
type ValidatorRegistration struct {
	NodeID        string `json:"nodeId"`
	WalletAddress string `json:"walletAddress"`
	Stake         string `json:"stake"`
	Status        string `json:"status"`
}

// ─── Halving / Vesting ────────────────────────────────────────────────────────

// HalvingEntry is a single row in the halving schedule.
type HalvingEntry struct {
	Year                int `json:"year"`
	MaxAnnualRewardPecu int `json:"maxAnnualRewardPecu"`
}

// HalvingSchedule is returned by pecu_getHalvingSchedule.
type HalvingSchedule struct {
	Schedule         []HalvingEntry `json:"schedule"`
	CurrentMaxAnnual int            `json:"currentMaxAnnual"`
	Note             string         `json:"note"`
}

// VestingEntry is a single row in the vesting schedule.
type VestingEntry struct {
	ReleaseYear       int `json:"releaseYear"`
	AmountMillionPecu int `json:"amountMillionPecu"`
}

// ─── Tokenomics ───────────────────────────────────────────────────────────────

// Tokenomics is returned by pecu_getTokenomics.
type Tokenomics struct {
	MaxSupply            string            `json:"maxSupply"`
	InitialSupply        string            `json:"initialSupply"`
	CirculatingSupply    string            `json:"circulatingSupply"`
	TotalBurned          string            `json:"totalBurned"`
	GasFeeRate           string            `json:"gasFeeRate"`
	BurnMechanism        string            `json:"burnMechanism"`
	ValidatorRewardRange string            `json:"validatorRewardRange"`
	DailyValidatorCap    string            `json:"dailyValidatorCap"`
	AnnualValidatorCap   string            `json:"annualValidatorCap"`
	HalvingFrequency     string            `json:"halvingFrequency"`
	NextHalving          string            `json:"nextHalving"`
	AllocationBreakdown  map[string]string `json:"allocationBreakdown"`
	VestingSchedule      []VestingEntry    `json:"vestingSchedule"`
}

// ─── Token ────────────────────────────────────────────────────────────────────

// DeployedToken is returned by pnp16_deployToken.
type DeployedToken struct {
	ContractAddress string `json:"contractAddress"`
	Name            string `json:"name"`
	Symbol          string `json:"symbol"`
	Decimals        int    `json:"decimals"`
	InitialSupply   string `json:"initialSupply"`
	Standard        string `json:"standard"`
	Status          string `json:"status"`
}

// TokenInfo is returned by pnp16_getToken.
type TokenInfo struct {
	ContractAddress string `json:"contractAddress"`
	Name            string `json:"name"`
	Symbol          string `json:"symbol"`
	Decimals        int    `json:"decimals"`
	TotalSupply     string `json:"totalSupply"`
	Creator         string `json:"creator"`
	CreatedAt       int64  `json:"createdAt"`
	IsPublic        bool   `json:"isPublic"`
	LedgerCount     int    `json:"ledgerCount"`
}

// TokenSummary is returned in the list of all tokens.
type TokenSummary struct {
	ContractAddress string `json:"contractAddress"`
	Name            string `json:"name"`
	Symbol          string `json:"symbol"`
	Standard        string `json:"standard"`
	TotalSupply     string `json:"total_supply"`
	Decimals        int    `json:"decimals"`
}

// MintResult is returned by pnp16_mint and pnp16_burn.
type MintResult struct {
	Success   bool   `json:"success"`
	NewSupply string `json:"newSupply"`
}

// MinedBlock is returned by pecu_mineBlock.
type MinedBlock struct {
	BlockHash string `json:"blockHash"`
	Height    uint64 `json:"height"`
	TxCount   int    `json:"txCount"`
	Validator string `json:"validator"`
	Status    string `json:"status"`
}

// ─── Escrow ───────────────────────────────────────────────────────────────────

// EscrowContract represents an MVault escrow.
type EscrowContract struct {
	EscrowID    string `json:"escrowId"`
	EscrowKey   string `json:"escrowKey"`
	OnChainHash string `json:"onChainHash"`
	Sender      string `json:"sender"`
	Receiver    string `json:"receiver"`
	Amount      string `json:"amount"`
	ReleaseDate int64  `json:"releaseDate"`
	Status      string `json:"status"`
}

// EscrowResult is returned by escrow_release and escrow_cancel.
type EscrowResult struct {
	Released bool   `json:"released,omitempty"`
	Canceled bool   `json:"canceled,omitempty"`
	Status   string `json:"status"`
}

// ─── Transfer Cards ───────────────────────────────────────────────────────────

// TransferCard is returned by transfercard_create.
type TransferCard struct {
	CardID        string `json:"cardId"`
	RedemptionKey string `json:"redemptionKey"`
	Amount        string `json:"amount"`
	ExpiresAt     *int64 `json:"expiresAt"`
	IsValid       bool   `json:"isValid"`
}

// TransferCardRedemption is returned by transfercard_redeem.
type TransferCardRedemption struct {
	Redeemed bool   `json:"redeemed"`
	Amount   string `json:"amount"`
}

// ─── Cold Storage ─────────────────────────────────────────────────────────────

// ColdStorageResult is returned by css_moveToColdStorage.
type ColdStorageResult struct {
	StorageKey string `json:"storageKey"`
	Amount     string `json:"amount"`
}

// ─── Access Keys ──────────────────────────────────────────────────────────────

// GAKSession is returned by gak_connect.
type GAKSession struct {
	KeyID     string `json:"keyId"`
	Connected bool   `json:"connected"`
}

// DAKRegistration is returned by dak_register and dak_verifyKyc.
type DAKRegistration struct {
	DAKID         string `json:"dakId"`
	DeveloperName string `json:"developerName"`
	IsKYCVerified bool   `json:"isKycVerified"`
	IsActive      bool   `json:"isActive"`
	Note          string `json:"note"`
}
