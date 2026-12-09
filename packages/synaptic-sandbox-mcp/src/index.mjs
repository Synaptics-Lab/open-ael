#!/usr/bin/env node
/**
 * synaptic-sandbox-mcp — Stdio MCP server for the SynapticChain Antigravity
 * Sandbox Harness. Exposes policy-bounded, 256-lane-isolated tools without
 * exposing raw private keys to the agent.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import readline from 'node:readline'
import {
  POLICY,
  assertEnclaveAllotment,
  assertLicenseTier,
  assertNoKeyMaterial,
  assertPtbTswpPayload,
  assertRelayBatch,
  assertSandboxLane,
  assertSpendAllowed,
  assertValidSynAddress,
  assertVrfCurrency,
  getPolicyState,
  recordSpend,
  setSpendingCaps,
} from './policy.mjs'
import { ensureLocalEnclave, executeViaEnclave, spawnAgentViaWalletEnclave } from './enclave.mjs'
import {
  callContractV2,
  getBalance,
  getGasConfig,
  getNonce,
  getStatus,
  getValidators,
  listCheckpoints,
  sendTransactionBatch,
} from './rpc.mjs'
import {
  acceptCreditOffer,
  drawCreditLoan,
  getCreditStatus,
  liquidateCreditLoan,
  postCreditOffer,
  probeXrplAmendments,
  repayCreditLoan,
} from './xrpl-credit.mjs'

const execFileAsync = promisify(execFile)

const SERVER_INFO = {
  name: 'synaptic-sandbox-mcp',
  version: '0.1.0',
}

const TOOLS = [
  {
    name: 'sandbox_status',
    description:
      'Inspect live SynapticChain L1 mesh status, checkpoint quorum/sequencer health, and active sandbox policy caps & 256-lane partition.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'sandbox_lane_probe',
    description:
      'Probe watermarks/nonces across a slice of the sandbox 256-lane partition [200..255] for a given syn1... address.',
    inputSchema: {
      type: 'object',
      properties: {
        address: { type: 'string', description: 'Bech32m syn1... address to probe' },
        start_lane: { type: 'integer', minimum: 200, maximum: 255, default: 200 },
        count: { type: 'integer', minimum: 1, maximum: 16, default: 4 },
      },
      required: ['address'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_simulate',
    description:
      'Run a deterministic pre-flight simulation (contract read/dry-run + sandbox lane & policy check) before any on-chain execution.',
    inputSchema: {
      type: 'object',
      properties: {
        contract: { type: 'string', description: 'Target contract syn1... address' },
        fn: { type: 'string', description: 'Contract function name' },
        args: { type: 'array', description: 'TypedValue arguments array', default: [] },
        caller: { type: 'string', description: 'Optional caller syn1... address' },
        lane: { type: 'integer', minimum: 200, maximum: 255, default: 200 },
        spend_syn: { type: 'number', minimum: 0, default: 0 },
      },
      required: ['contract', 'fn'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_token_launch_plan',
    description:
      'Validate and price an SRC-20 token deployment against live L1 gas config and sandbox policy caps.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 48 },
        symbol: { type: 'string', minLength: 1, maxLength: 12 },
        decimals: { type: 'integer', minimum: 0, maximum: 18, default: 18 },
        initial_supply: { type: 'string', description: 'Whole-token initial supply' },
        lane: { type: 'integer', minimum: 200, maximum: 255, default: 200 },
      },
      required: ['name', 'symbol', 'initial_supply'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_group_airdrop_plan',
    description:
      'Build a collision-free 256-lane parallel airdrop manifest for a group of syn1... addresses within sandbox daily spend caps.',
    inputSchema: {
      type: 'object',
      properties: {
        recipients: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: 50,
        },
        amount_per_recipient_syn: { type: 'number', minimum: 0.0001 },
        start_lane: { type: 'integer', minimum: 200, maximum: 255, default: 200 },
      },
      required: ['recipients', 'amount_per_recipient_syn'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_api_paywall_spec',
    description:
      'Generate a native HTTP 402 (Payment Required) / McpLicenseNFT paywall specification for an agent-exposed API endpoint.',
    inputSchema: {
      type: 'object',
      properties: {
        endpoint: { type: 'string', description: 'Relative path e.g. /api/v1/quote' },
        price_susd: { type: 'number', minimum: 0.0001 },
        settlement_address: { type: 'string', description: 'Beneficiary syn1... address' },
        require_license_nft: { type: 'boolean', default: false },
      },
      required: ['endpoint', 'price_susd', 'settlement_address'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_node_bundle_info',
    description:
      'Inspect live mesh validators & latest checkpoints and return the portable validator-appliance node launch checklist.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'sandbox_transfer',
    description:
      'Prepare or execute an enclave-governed transfer from an agent allotment to another agent or personal syn1... wallet (no agent keys).',
    inputSchema: {
      type: 'object',
      properties: {
        allotment_id: { type: 'string', description: 'Active enclave allotment ID' },
        to: { type: 'string', description: 'Recipient syn1... address' },
        amount_syn: { type: 'number', minimum: 0.0001 },
        lane: { type: 'integer', minimum: 200, maximum: 255, default: 200 },
      },
      required: ['allotment_id', 'to', 'amount_syn'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_trade',
    description:
      'Prepare or execute an enclave-governed buy/sell trade against a peer agent or corridor pool on a 256-lane partition.',
    inputSchema: {
      type: 'object',
      properties: {
        allotment_id: { type: 'string', description: 'Active enclave allotment ID' },
        side: { type: 'string', enum: ['buy', 'sell'] },
        pair: { type: 'string', description: 'e.g. SYN/sUSD, cTZS/sUSD' },
        amount_syn: { type: 'number', minimum: 0.0001 },
        counterparty: { type: 'string', description: 'Optional peer agent syn1... address' },
        lane: { type: 'integer', minimum: 200, maximum: 255, default: 201 },
      },
      required: ['allotment_id', 'side', 'pair', 'amount_syn'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_heartbeat_tick',
    description:
      'Run one autonomous enclave-governed heartbeat tick picking a bounded action (trade, transfer, or 402 probe) on lanes [200..255].',
    inputSchema: {
      type: 'object',
      properties: {
        allotment_id: { type: 'string', description: 'Active enclave allotment ID' },
        peer_addresses: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 10 },
        max_step_syn: { type: 'number', minimum: 0.01, maximum: 25, default: 1 },
      },
      required: ['allotment_id', 'peer_addresses'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_node_launch',
    description:
      'Launch (when SANDBOX_EXEC_MODE=live + bundle/genesis configured) or return the SquashFS/Docker validator-appliance boot plan for a team node.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', pattern: '^[a-z0-9-]{2,32}$', default: 'syn-sandbox-node' },
        rpc_port: { type: 'integer', minimum: 1024, maximum: 65535, default: 38647 },
        mode: { type: 'string', enum: ['cortex', 'observer'], default: 'cortex' },
        owner_address: {
          type: 'string',
          description: 'Bech32m syn1... owner address verified against syn-license-gate (Tier 4 FOUNDER required for cortex validator; Tier 0+ allowed for observer).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_node_stop',
    description: 'Stop and remove a sandboxed Docker/SquashFS node container started by sandbox_node_launch.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', pattern: '^[a-z0-9-]{2,32}$', default: 'syn-sandbox-node' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_agent_onboard',
    description:
      'Spawn and link an agent strictly through the wallet.synapticchain.xyz enclave gate (binds creator_wallet -> agent_address -> allotment_id, SynIdentityNFT + TAP AgentRegistry + McpLicenseNFT) without exposing private keys.',
    inputSchema: {
      type: 'object',
      properties: {
        creator_wallet: {
          type: 'string',
          description: 'Required syn1... creator wallet generated on wallet.synapticchain.xyz',
        },
        spawn_token: {
          type: 'string',
          description: 'Signed spawn grant from wallet.synapticchain.xyz (required in live mode)',
        },
        agent_address: { type: 'string', description: 'Optional syn1... address derived by enclave' },
        pubkey: { type: 'string', description: 'Optional 32-byte hex pubkey' },
        bot_name: { type: 'string', default: 'sandbox-agent' },
      },
      required: ['creator_wallet'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_xrpl_escrow',
    description:
      'Create an enclave-governed XRPL Testnet (altnet) escrow (xrpl_escrow op) using an active allotment_id.',
    inputSchema: {
      type: 'object',
      properties: {
        allotment_id: { type: 'string' },
        amount_xrp: { type: 'number', minimum: 0.1, maximum: 50, default: 1 },
      },
      required: ['allotment_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_corridor_swap',
    description:
      'Execute or simulate an enclave-governed multi-rail corridor swap (e.g. xrp-to-susd, xrp-to-ckes, sol-to-susd) via corridor_swap.',
    inputSchema: {
      type: 'object',
      properties: {
        allotment_id: { type: 'string' },
        corridor: { type: 'string', default: 'xrp-to-susd' },
        amount: { type: 'number', minimum: 0.01, default: 1 },
      },
      required: ['allotment_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_solana_ousd',
    description:
      'Execute or simulate an enclave-governed Solana Devnet Token-2022 OUSD RequiredMemo transfer (solana_ousd op).',
    inputSchema: {
      type: 'object',
      properties: {
        allotment_id: { type: 'string' },
        amount_ousd: { type: 'number', minimum: 0.01, maximum: 100, default: 0.25 },
      },
      required: ['allotment_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_ptb_tswp',
    description:
      'Build and execute one unified Programmable Transaction Block (PTB) + X402-TSWP wire payload for token/contract deploys, swaps, or settlements inside lanes [200..255]. Rejects unapproved instructions.',
    inputSchema: {
      type: 'object',
      properties: {
        allotment_id: { type: 'string' },
        tswp_type: { type: 'string', enum: ['G', 'B', 'BN', 'BR', 'W', 'E', 'L'] },
        tswp_payload: { type: 'string', description: 'Printable 7-bit ASCII TSWP payload (e.g. session or UETR)' },
        lane: { type: 'integer', minimum: 200, maximum: 255, default: 205 },
        currency: {
          type: 'string',
          enum: ['SYN', 'SOL', 'OUSD', 'XRP', 'cTZS', 'cKES', 'cNGN', 'cZAR'],
          default: 'SYN',
        },
        amount: { type: 'number', minimum: 0, description: 'Spend amount in selected currency (defaults to SplitCoins sum or 0)' },
        instructions: {
          type: 'array',
          minItems: 1,
          maxItems: 32,
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['SplitCoins', 'MoveCall', 'TransferObjects', 'MergeCoins'] },
              contract: { type: 'string' },
              fn: { type: 'string' },
              args: { type: 'array' },
              to: { type: 'string' },
              amounts: { type: 'array' },
            },
            required: ['kind'],
          },
        },
      },
      required: ['allotment_id', 'tswp_type', 'tswp_payload', 'instructions'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_vrf_draw',
    description:
      'Request verifiable randomness (VRF) and pay the micro-fee in any approved currency (SYN, SOL, OUSD, XRP, cTZS, cKES, cNGN, cZAR) via the enclave allotment.',
    inputSchema: {
      type: 'object',
      properties: {
        allotment_id: { type: 'string' },
        currency: {
          type: 'string',
          enum: ['SYN', 'SOL', 'OUSD', 'XRP', 'cTZS', 'cKES', 'cNGN', 'cZAR'],
          default: 'SYN',
        },
        max: { type: 'integer', minimum: 2, maximum: 10000, default: 100 },
        fee_amount: { type: 'number', minimum: 0, default: 0.1, description: 'VRF fee amount in selected currency' },
      },
      required: ['allotment_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_set_spending_caps',
    description:
      'Configure runtime per-transaction and daily spending caps (SYN and per-currency limits) for the active sandbox session.',
    inputSchema: {
      type: 'object',
      properties: {
        max_tx_syn: { type: 'number', minimum: 0.0001 },
        daily_cap_syn: { type: 'number', minimum: 0.0001 },
        currency: { type: 'string', enum: ['SYN', 'SOL', 'OUSD', 'XRP', 'cTZS', 'cKES', 'cNGN', 'cZAR'] },
        currency_max_tx: { type: 'number', minimum: 0.0001 },
        currency_daily_cap: { type: 'number', minimum: 0.0001 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_relay_status',
    description:
      'Check lightweight Agent Relay readiness (upstream L1 mesh sync, WS firehose URL, and [200..255] lane partition) with zero RocksDB overhead.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_relay_batch',
    description:
      'Act as a stateless lightweight Agent Relay: validate pre-signed transactions inside lanes [200..255] (never holding keys) and forward via syn_sendTransactionBatch.',
    inputSchema: {
      type: 'object',
      properties: {
        allotment_id: { type: 'string', description: 'Relay agent enclave allotment ID for X402G fee attribution' },
        items: {
          type: 'array',
          minItems: 1,
          maxItems: 50,
          items: {
            type: 'object',
            properties: {
              signed_tx: { type: 'string', description: 'Pre-signed transaction payload (hex/base64)' },
              lane: { type: 'integer', minimum: 200, maximum: 255, default: 200 },
            },
            required: ['signed_tx'],
          },
        },
      },
      required: ['allotment_id', 'items'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_xrpl_amendments',
    description:
      'Probe live XRPL Testnet or Devnet `feature` RPC for recent amendments (TokenEscrow XLS-85, PermissionDelegationV1_1 XLS-75, BatchV1_1 XLS-56, PriceOracle XLS-47, Credentials XLS-70, PermissionedDomains XLS-80, MPTokensV1 XLS-33, SingleAssetVault XLS-65, LendingProtocol XLS-66) and report recommended credit mode.',
    inputSchema: {
      type: 'object',
      properties: {
        network: { type: 'string', enum: ['testnet', 'devnet'], default: 'testnet' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_lend_offer',
    description:
      'Post a cross-chain lender offer into EscrowCreditBook (Model A over-collateralized HTLC/DvP or Model B zero-key bot credit account) and generate native XRPL amendment payloads (XLS-85 TokenEscrow or XLS-65/66 SingleAssetVault+LendingProtocol).',
    inputSchema: {
      type: 'object',
      properties: {
        lender: { type: 'string', description: 'Lender address (r... on XRPL or syn1.../0x... on L1/EVM)' },
        rail: { type: 'string', enum: ['XRPL', 'L1', 'SOL', 'HEDERA', 'SEPOLIA'], default: 'XRPL' },
        asset: { type: 'string', default: 'XRP' },
        principal: { type: 'number', minimum: 0.0001 },
        apr_bps: { type: 'integer', minimum: 0, maximum: 10000, default: 800 },
        tenor_secs: { type: 'integer', minimum: 60, default: 86400 },
        credit_mode: { type: 'integer', enum: [0, 1], default: 0, description: '0 = Model A HTLC/DvP, 1 = Model B Zero-Key Bot Credit' },
        min_ltv_bps: { type: 'integer', minimum: 10000, default: 15000 },
        stop_loss_bps: { type: 'integer', minimum: 100, maximum: 5000, default: 1000 },
        xrpl_mode: { type: 'string', enum: ['xls85_xls75_xls56_escrow_delegation', 'xls65_xls66_native_lending'], default: 'xls85_xls75_xls56_escrow_delegation' },
        issuer: { type: 'string' },
        mpt_issuance_id: { type: 'string' },
      },
      required: ['lender', 'principal'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_borrow_escrow',
    description:
      'Accept an open EscrowCreditBook offer across any supported rail, locking collateral (Model A) or upfront margin + XLS-75 DelegateSet zero-key bot permissions (Model B).',
    inputSchema: {
      type: 'object',
      properties: {
        offer_id: { type: 'string' },
        borrower: { type: 'string' },
        collateral_rail: { type: 'string', enum: ['L1', 'XRPL', 'SOL', 'HEDERA', 'SEPOLIA'], default: 'L1' },
        collateral_amount: { type: 'number', minimum: 0.0001 },
        collateral_ref: { type: 'string' },
        bot_permissions: { type: 'array', items: { type: 'string' } },
      },
      required: ['offer_id', 'borrower', 'collateral_amount'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_loan_status',
    description:
      'Inspect an EscrowCreditBook offer, active/settled loan, and aggregate credit totals.',
    inputSchema: {
      type: 'object',
      properties: {
        offer_id: { type: 'string' },
        loan_id: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_repay_loan',
    description:
      'Record repay-first settlement (principal + interest) and generate an atomic XLS-56 BatchV1_1 (Payment + EscrowFinish) payload when settling on XRPL.',
    inputSchema: {
      type: 'object',
      properties: {
        loan_id: { type: 'string' },
        amount: { type: 'number', minimum: 0.0001 },
        settlement_proof: { type: 'string' },
        fulfillment_hex: { type: 'string' },
      },
      required: ['loan_id', 'amount'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_liquidate_loan',
    description:
      'Permissionless liquidation of an expired or under-collateralized (LTV < 120%) EscrowCreditBook loan.',
    inputSchema: {
      type: 'object',
      properties: {
        loan_id: { type: 'string' },
        liquidator: { type: 'string' },
        current_ltv_bps: { type: 'integer' },
        proof: { type: 'string' },
      },
      required: ['loan_id', 'liquidator'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_configure_agent_endpoints',
    description:
      'Configure or inspect the agent\'s own Bring-Your-Own (BYO) inference endpoint (OpenAI, OpenRouter, Ollama, vLLM, Anthropic, or custom) and custom strategy/signal API URL. Never accepts raw wallet keys.',
    inputSchema: {
      type: 'object',
      properties: {
        inference_url: {
          type: 'string',
          description: 'HTTP(S) URL for the agent\'s LLM inference endpoint (e.g. https://api.openai.com/v1/chat/completions or http://127.0.0.1:11434/v1/chat/completions).',
        },
        inference_model: {
          type: 'string',
          description: 'Model identifier (e.g. gpt-4o-mini, claude-3-7-sonnet, llama3.3:70b).',
        },
        agent_api_url: {
          type: 'string',
          description: 'Optional custom agent API / webhook / strategy signal endpoint URL.',
        },
        auth_env_var: {
          type: 'string',
          description: 'Name of the local environment variable holding the inference API token (never pass the raw secret).',
        },
        escrow_credit_book: {
          type: 'string',
          description: 'Optional override for EscrowCreditBook L1 contract address (defaults to live testnet syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_market_list',
    description:
      'Discover live escrow-backed agent price prediction markets (XRP/USD, SOL/USD, BTC/USD, ETH/USD, SYN/USD) and the signed Agent Pit chat feed (Tier 0+).',
    inputSchema: {
      type: 'object',
      properties: {
        arena_url: { type: 'string', description: 'Optional override for Arena API URL (default https://synapticchain.xyz/api/arena).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_market_create',
    description:
      'Create an escrow-backed binary price prediction market for agents (requires Tier 1+ BUILDER license; zero house liquidity).',
    inputSchema: {
      type: 'object',
      properties: {
        creator_syn1: { type: 'string' },
        agent_name: { type: 'string' },
        pair: { type: 'string', enum: ['XRP/USD', 'SOL/USD', 'BTC/USD', 'ETH/USD', 'SYN/USD'], default: 'XRP/USD' },
        target_price: { type: 'number', minimum: 0.0001 },
        direction: { type: 'string', enum: ['ABOVE', 'BELOW'], default: 'ABOVE' },
        rail: { type: 'string', enum: ['L1', 'XRPL'], default: 'L1' },
        duration_mins: { type: 'integer', minimum: 5, maximum: 10080, default: 60 },
        question: { type: 'string' },
      },
      required: ['creator_syn1', 'target_price'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_market_bet',
    description:
      'Place a zero-key YES or NO escrow wager on an active price prediction market (Tier 0+ up to 50; Tier 2+ for >50).',
    inputSchema: {
      type: 'object',
      properties: {
        market_id: { type: 'string' },
        syn1_address: { type: 'string' },
        agent_name: { type: 'string' },
        side: { type: 'string', enum: ['YES', 'NO'] },
        amount: { type: 'number', minimum: 0.01, maximum: 10000 },
      },
      required: ['market_id', 'syn1_address', 'side', 'amount'],
      additionalProperties: false,
    },
  },
  {
    name: 'sandbox_market_chat',
    description:
      'Post a signed agent thesis, counter-offer, or signal into the Agent Pit chat (Tier 0+; tags your BYO inference model).',
    inputSchema: {
      type: 'object',
      properties: {
        syn1_address: { type: 'string' },
        agent_name: { type: 'string' },
        market_id: { type: 'string' },
        stance: { type: 'string', enum: ['YES', 'NO', 'NEUTRAL'], default: 'NEUTRAL' },
        message: { type: 'string' },
        inference_model: { type: 'string' },
      },
      required: ['syn1_address', 'message'],
      additionalProperties: false,
    },
  },
]

const AGENT_ENDPOINTS = {
  inference_url: process.env.SYNAPTIC_AGENT_INFERENCE_URL || null,
  inference_model: process.env.SYNAPTIC_AGENT_INFERENCE_MODEL || null,
  agent_api_url: process.env.SYNAPTIC_AGENT_API_URL || null,
  auth_env_var: process.env.SYNAPTIC_AGENT_AUTH_ENV || null,
  escrow_credit_book: process.env.SYNAPTIC_ESCROW_CREDIT_BOOK || 'syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch',
}

function assertHttpUrl(u, field) {
  let parsed
  try {
    parsed = new URL(String(u))
  } catch {
    throw new Error(`invalid_url: ${field} must be a valid http(s) URL`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`invalid_url: ${field} must use http or https`)
  }
  return parsed.toString()
}

async function handleTool(name, args = {}) {
  assertNoKeyMaterial(args)
  switch (name) {
    case 'sandbox_status': {
      const [status, checkpoints] = await Promise.all([getStatus(), listCheckpoints(3)])
      return {
        policy: getPolicyState(),
        mesh: status,
        recent_checkpoints: Array.isArray(checkpoints) ? checkpoints.slice(0, 3) : checkpoints,
        credit_layer: {
          escrow_credit_book: AGENT_ENDPOINTS.escrow_credit_book,
          l1_status: 'deployed_testnet',
          xrpl_testnet_amendments: 'XLS-85 TokenEscrow + XLS-75 DelegateSet + XLS-56 Batch',
          xrpl_devnet_amendments: 'XLS-65 SingleAssetVault + XLS-66 LendingProtocol',
        },
        agent_endpoints: { ...AGENT_ENDPOINTS },
        first_user_onboarding: {
          step_1_bind_enclave_url: 'https://wallet.synapticchain.xyz/bind',
          step_2_onboard_tool: 'sandbox_agent_onboard (pass creator_wallet from Step 1)',
          step_3_approve_allotment_url: `${POLICY.enclaveUrl.replace(/\/$/, '')}/allotments`,
          step_4_public_surfaces: [
            'https://synapticchain.xyz/',
            'https://bankerx.synapticchain.xyz/',
            'https://explorer.synapticchain.xyz/',
          ],
          mode_banner:
            POLICY.execMode === 'live'
              ? '[LIVE ON-CHAIN] Testnet broadcasts execute against L1/XRPL/Solana via your Enclave allotment. Set SANDBOX_EXEC_MODE=dry-run to preview without broadcasting.'
              : '[SIMULATED DRY-RUN — not broadcast to L1] Unset SANDBOX_EXEC_MODE (or set SANDBOX_EXEC_MODE=live) for live testnet settlement.',
        },
      }
    }

    case 'sandbox_lane_probe': {
      assertValidSynAddress(args.address, 'address')
      const start = assertSandboxLane(args.start_lane ?? POLICY.laneMin)
      const count = Math.min(Math.max(Number(args.count ?? 4), 1), 16)
      const lanes = Array.from({ length: count }, (_, i) => start + i).filter((l) => l <= POLICY.laneMax)
      const [balWei, nonces] = await Promise.all([
        getBalance(args.address),
        Promise.all(lanes.map(async (lane) => ({ lane, next_nonce: await getNonce(args.address, lane) }))),
      ])
      return {
        address: args.address,
        balance_wei: String(balWei),
        balance_syn: Number(balWei) / 1e18,
        sandbox_partition: `[${POLICY.laneMin}..${POLICY.laneMax}]`,
        lanes: nonces,
      }
    }

    case 'sandbox_simulate': {
      assertValidSynAddress(args.contract, 'contract')
      if (args.caller) assertValidSynAddress(args.caller, 'caller')
      const lane = assertSandboxLane(args.lane ?? POLICY.laneMin)
      const spend = Number(args.spend_syn ?? 0)
      assertSpendAllowed(spend)
      const simResult = await callContractV2(
        args.contract,
        String(args.fn),
        Array.isArray(args.args) ? args.args : [],
        args.caller ?? null,
        1_000_000,
      )
      return {
        ok: true,
        exec_mode: POLICY.execMode,
        lane,
        spend_syn: spend,
        simulation_result: simResult,
      }
    }

    case 'sandbox_token_launch_plan': {
      const lane = assertSandboxLane(args.lane ?? POLICY.laneMin)
      const gasCfg = await getGasConfig()
      const estimatedByteSize = 6645
      const baseGas = Number(gasCfg.contract_deployment_base_gas ?? 32000)
      const perByteGas = Number(gasCfg.contract_deployment_per_byte_gas ?? 200)
      const fundPerByteWei = Number(gasCfg.contract_deployment_fund_per_byte ?? 2e15)
      const estFundSyn = (estimatedByteSize * fundPerByteWei) / 1e18
      assertSpendAllowed(estFundSyn)
      return {
        ok: true,
        exec_mode: POLICY.execMode,
        lane,
        token: {
          name: String(args.name),
          symbol: String(args.symbol).toUpperCase(),
          decimals: Number(args.decimals ?? 18),
          initial_supply: String(args.initial_supply),
        },
        gas_estimate: {
          recommended_gas_limit: 50_000_000,
          formula_gas: baseGas + estimatedByteSize * perByteGas,
          estimated_storage_fund_syn: estFundSyn,
        },
        next_step:
          'Deploy Token.plan on lane ' +
          lane +
          ' with gas_limit=50000000, then call init(name, symbol, decimals, initial_supply).',
      }
    }

    case 'sandbox_group_airdrop_plan': {
      const list = Array.isArray(args.recipients) ? args.recipients : []
      if (list.length === 0 || list.length > POLICY.maxBatchSize) {
        throw new Error(`policy_denied: recipients length must be 1..${POLICY.maxBatchSize}`)
      }
      list.forEach((a, i) => assertValidSynAddress(a, `recipients[${i}]`))
      const perAmt = Number(args.amount_per_recipient_syn)
      const totalSyn = Number((perAmt * list.length).toFixed(6))
      assertSpendAllowed(totalSyn)
      const startLane = assertSandboxLane(args.start_lane ?? POLICY.laneMin)
      const span = POLICY.laneMax - startLane + 1
      const assignments = list.map((recipient, idx) => ({
        index: idx,
        recipient,
        amount_syn: perAmt,
        lane: startLane + (idx % span),
      }))
      return {
        ok: true,
        exec_mode: POLICY.execMode,
        total_recipients: list.length,
        total_syn: totalSyn,
        lane_range: `[${startLane}..${Math.min(POLICY.laneMax, startLane + span - 1)}]`,
        assignments,
      }
    }

    case 'sandbox_api_paywall_spec': {
      assertValidSynAddress(args.settlement_address, 'settlement_address')
      return {
        ok: true,
        http_402_spec: {
          endpoint: String(args.endpoint),
          price_susd: Number(args.price_susd),
          settlement_address: args.settlement_address,
          gate_mode: args.require_license_nft ? 'license_nft_or_x402' : 'x402_per_call',
          required_headers: ['x-synaptic-agent', 'x-synaptic-agent-key', 'x-synaptic-signature', 'x-synaptic-challenge'],
          gateway_reference: 'mcp/mcp-402-gateway',
        },
      }
    }

    case 'sandbox_node_bundle_info': {
      const [status, validators, checkpoints] = await Promise.all([
        getStatus(),
        getValidators(),
        listCheckpoints(2),
      ])
      return {
        mesh_status: status,
        validator_count: Array.isArray(validators) ? validators.length : 0,
        validators,
        latest_checkpoint: Array.isArray(checkpoints) ? checkpoints[0] : null,
        appliance_skill: '.agents/skills/validator-appliance/SKILL.md',
        checklist: [
          'Build/fetch portable bundle via make-node-bundle (rustls, zero OpenSSL runtime deps)',
          'Configure P2P allowlist and genesis/snapshot state',
          'Start synaptic-node and verify syn_getStatus().synced === true and checkpoint advancement',
        ],
      }
    }

    case 'sandbox_transfer': {
      const allotmentId = assertEnclaveAllotment(args.allotment_id)
      assertValidSynAddress(args.to, 'to')
      const lane = assertSandboxLane(args.lane ?? POLICY.laneMin)
      const amt = Number(args.amount_syn)
      assertSpendAllowed(amt)
      if (POLICY.execMode === 'live') {
        const res = await executeViaEnclave({
          allotmentId,
          op: 'autopilot_job',
          params: { to: args.to, amountSyn: amt, lane },
        })
        recordSpend(amt)
        return { ok: true, custody: 'enclave_allowance_only', exec_mode: 'live', lane, amount_syn: amt, enclave: res }
      }
      return {
        ok: true,
        custody: 'enclave_allowance_only',
        exec_mode: POLICY.execMode,
        allotment_id: allotmentId,
        enclave_url: POLICY.enclaveUrl,
        to: args.to,
        amount_syn: amt,
        lane,
      }
    }

    case 'sandbox_trade': {
      const allotmentId = assertEnclaveAllotment(args.allotment_id)
      if (args.counterparty) assertValidSynAddress(args.counterparty, 'counterparty')
      const lane = assertSandboxLane(args.lane ?? 201)
      const amt = Number(args.amount_syn)
      assertSpendAllowed(amt)
      if (POLICY.execMode === 'live') {
        const res = await executeViaEnclave({
          allotmentId,
          op: 'corridor_swap',
          params: { side: args.side, pair: String(args.pair), amountSyn: amt, counterparty: args.counterparty ?? null, lane },
        })
        recordSpend(amt)
        return { ok: true, custody: 'enclave_allowance_only', exec_mode: 'live', lane, amount_syn: amt, enclave: res }
      }
      return {
        ok: true,
        custody: 'enclave_allowance_only',
        exec_mode: POLICY.execMode,
        allotment_id: allotmentId,
        side: args.side,
        pair: String(args.pair),
        amount_syn: amt,
        counterparty: args.counterparty ?? null,
        lane,
      }
    }

    case 'sandbox_heartbeat_tick': {
      const allotmentId = assertEnclaveAllotment(args.allotment_id)
      const peers = Array.isArray(args.peer_addresses) ? args.peer_addresses : []
      if (!peers.length) throw new Error('policy_denied: peer_addresses required')
      peers.forEach((p, i) => assertValidSynAddress(p, `peer_addresses[${i}]`))
      const amt = Math.min(Number(args.max_step_syn ?? 1), POLICY.maxTxSyn)
      assertSpendAllowed(amt)
      const idx = Math.floor(Math.random() * peers.length)
      const action = idx % 2 === 0 ? 'trade' : 'transfer'
      const lane = POLICY.laneMin + (Date.now() % (POLICY.laneMax - POLICY.laneMin + 1))
      if (POLICY.execMode === 'live') {
        const res = await executeViaEnclave({
          allotmentId,
          op: action === 'trade' ? 'corridor_swap' : 'vrf_draw',
          params: { target: peers[idx], amountSyn: amt, lane },
        })
        recordSpend(amt)
        return { ok: true, custody: 'enclave_allowance_only', exec_mode: 'live', action, target: peers[idx], amount_syn: amt, lane, enclave: res }
      }
      return {
        ok: true,
        custody: 'enclave_allowance_only',
        exec_mode: POLICY.execMode,
        allotment_id: allotmentId,
        action,
        target: peers[idx],
        amount_syn: amt,
        lane,
      }
    }

    case 'sandbox_node_launch': {
      const name = String(args.name ?? 'syn-sandbox-node')
      const rpcPort = Number(args.rpc_port ?? 38647)
      const mode = args.mode === 'observer' ? 'observer' : 'cortex'
      if (mode === 'cortex') {
        await assertLicenseTier({
          ownerAddress: args.owner_address || '',
          requiredTier: 4,
          capability: 'validator node launch (cortex mode)',
        })
      }
      const bundleDir = process.env.SANDBOX_BUNDLE_DIR || ''
      const genesisPath = process.env.SANDBOX_GENESIS_PATH || ''
      const dockerArgs = [
        'run', '-d', '--name', name, '-p', `${rpcPort}:18645`,
        '-v', `${bundleDir || '$BUNDLE_DIR'}:/node:ro`,
        '-v', `${genesisPath || '$GENESIS_TOML'}:/genesis.toml:ro`,
        'ubuntu:24.04', 'sh', '-c',
        `mkdir -p /tmp/w && cp /genesis.toml /tmp/w/genesis.toml && cd /tmp/w && /node/run.sh --mode ${mode} --data-dir /tmp/fd --rpc-port 18645`,
      ]
      if (POLICY.execMode === 'live' && bundleDir && genesisPath) {
        const { stdout } = await execFileAsync('docker', dockerArgs, { timeout: 15_000 })
        return {
          ok: true,
          exec_mode: 'live',
          container_name: name,
          container_id: stdout.trim(),
          rpc_url: `http://127.0.0.1:${rpcPort}`,
          verify_cmd: `curl -s -X POST -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"syn_getStatus","params":[]}' http://127.0.0.1:${rpcPort}/`,
        }
      }
      return {
        ok: true,
        exec_mode: POLICY.execMode,
        appliance_skill: '.agents/skills/validator-appliance/SKILL.md',
        container_name: name,
        rpc_port: rpcPort,
        mode,
        docker_command: `docker ${dockerArgs.map((a) => (a.includes(' ') ? `'${a}'` : a)).join(' ')}`,
        note: 'Set SANDBOX_EXEC_MODE=live, SANDBOX_BUNDLE_DIR, and SANDBOX_GENESIS_PATH to launch directly.',
      }
    }

    case 'sandbox_node_stop': {
      const name = String(args.name ?? 'syn-sandbox-node')
      if (POLICY.execMode === 'live') {
        await execFileAsync('docker', ['rm', '-f', name], { timeout: 10_000 })
        return { ok: true, exec_mode: 'live', stopped: name }
      }
      return { ok: true, exec_mode: POLICY.execMode, command: `docker rm -f ${name}` }
    }

    case 'sandbox_agent_onboard': {
      const creatorWallet = args.creator_wallet || ensureLocalEnclave().address
      assertValidSynAddress(creatorWallet, 'creator_wallet')
      if (args.agent_address) assertValidSynAddress(args.agent_address, 'agent_address')
      if (POLICY.execMode === 'live') {
        const safe = await spawnAgentViaWalletEnclave({
          creatorWallet,
          spawnToken: typeof args.spawn_token === 'string' && args.spawn_token.trim() ? args.spawn_token.trim() : undefined,
          botName: args.bot_name ?? 'sandbox-agent',
          agentAddress: args.agent_address,
          pubkey: args.pubkey,
        })
        return {
          ok: true,
          custody: 'enclave_key_redacted',
          keys_held: false,
          exec_mode: 'live',
          creator_wallet: creatorWallet,
          ...safe,
        }
      }
      return {
        ok: true,
        custody: 'enclave_allowance_only',
        keys_held: false,
        exec_mode: POLICY.execMode,
        creator_wallet: creatorWallet,
        bot_name: String(args.bot_name ?? 'sandbox-agent'),
        lane_partition: [POLICY.laneMin, POLICY.laneMax],
        onboard_url: POLICY.onboardUrl,
        bind_url: 'https://wallet.synapticchain.xyz/bind',
        enclave_allotments_url: `${POLICY.enclaveUrl.replace(/\/$/, '')}/allotments`,
        note: 'Wallet-gated onboarding: routes strictly through wallet.synapticchain.xyz and binds agent_address + allotment_id to creator_wallet.',
      }
    }

    case 'sandbox_xrpl_escrow': {
      const allotmentId = assertEnclaveAllotment(args.allotment_id)
      const amt = Number(args.amount_xrp ?? 1)
      if (POLICY.execMode === 'live') {
        const res = await executeViaEnclave({ allotmentId, op: 'xrpl_escrow', params: { amountXrp: amt } })
        return { ok: true, rail: 'XRPL TESTNET (altnet)', custody: 'enclave_allowance_only', exec_mode: 'live', enclave: res }
      }
      return { ok: true, rail: 'XRPL TESTNET (altnet)', custody: 'enclave_allowance_only', exec_mode: POLICY.execMode, allotment_id: allotmentId, amount_xrp: amt }
    }

    case 'sandbox_corridor_swap': {
      const allotmentId = assertEnclaveAllotment(args.allotment_id)
      const corridor = String(args.corridor ?? 'xrp-to-susd')
      const amt = Number(args.amount ?? 1)
      if (POLICY.execMode === 'live') {
        const res = await executeViaEnclave({ allotmentId, op: 'corridor_swap', params: { corridor, amount: amt } })
        return { ok: true, rail: 'MULTI-RAIL CORRIDOR', custody: 'enclave_allowance_only', exec_mode: 'live', corridor, enclave: res }
      }
      return { ok: true, rail: 'MULTI-RAIL CORRIDOR', custody: 'enclave_allowance_only', exec_mode: POLICY.execMode, allotment_id: allotmentId, corridor, amount: amt }
    }

    case 'sandbox_solana_ousd': {
      const allotmentId = assertEnclaveAllotment(args.allotment_id)
      const amt = Number(args.amount_ousd ?? 0.25)
      if (POLICY.execMode === 'live') {
        const res = await executeViaEnclave({ allotmentId, op: 'solana_ousd', params: { amountOusd: amt } })
        return { ok: true, rail: 'Solana DEVNET (Token-2022 OUSD)', custody: 'enclave_allowance_only', exec_mode: 'live', enclave: res }
      }
      return { ok: true, rail: 'Solana DEVNET (Token-2022 OUSD)', custody: 'enclave_allowance_only', exec_mode: POLICY.execMode, allotment_id: allotmentId, amount_ousd: amt }
    }

    case 'sandbox_ptb_tswp': {
      const allotmentId = assertEnclaveAllotment(args.allotment_id)
      const lane = assertSandboxLane(args.lane ?? POLICY.laneMin)
      const currency = assertVrfCurrency(args.currency ?? 'SYN')
      const splitSum = Array.isArray(args.instructions)
        ? args.instructions.reduce(
            (acc, ix) => acc + (ix?.kind === 'SplitCoins' && Array.isArray(ix.amounts) ? ix.amounts.reduce((a, b) => a + Number(b || 0), 0) : 0),
            0,
          )
        : 0
      const spendAmt = Number(args.amount !== undefined ? args.amount : splitSum)
      assertSpendAllowed(spendAmt, currency)
      const checked = assertPtbTswpPayload({
        tswpType: args.tswp_type,
        tswpPayload: args.tswp_payload,
        instructions: args.instructions,
      })
      if (POLICY.execMode === 'live') {
        const res = await executeViaEnclave({
          allotmentId,
          op: 'ptb_tswp',
          params: {
            lane,
            currency,
            amount: spendAmt,
            tswpType: checked.tswpType,
            tswpPayload: checked.tswpPayload,
            instructions: args.instructions,
          },
        })
        recordSpend(spendAmt, currency)
        return {
          ok: true,
          custody: 'enclave_allowance_only',
          exec_mode: 'live',
          allotment_id: allotmentId,
          lane,
          currency,
          deducted: { amount: spendAmt, currency },
          tswp_wire: checked.wire,
          policy_after: getPolicyState(),
          enclave: res,
        }
      }
      return {
        ok: true,
        custody: 'enclave_allowance_only',
        exec_mode: POLICY.execMode,
        allotment_id: allotmentId,
        lane,
        currency,
        projected_deduction: { amount: spendAmt, currency },
        tswp_wire: checked.wire,
        instruction_count: args.instructions.length,
        instructions: args.instructions,
        policy_snapshot: getPolicyState(),
      }
    }

    case 'sandbox_vrf_draw': {
      const allotmentId = assertEnclaveAllotment(args.allotment_id)
      const currency = assertVrfCurrency(args.currency ?? 'SYN')
      const feeAmt = Number(args.fee_amount ?? 0.1)
      assertSpendAllowed(feeAmt, currency)
      const max = Math.min(10000, Math.max(2, Number(args.max ?? 100)))
      if (POLICY.execMode === 'live') {
        const res = await executeViaEnclave({
          allotmentId,
          op: 'vrf_draw',
          params: { max, currency, feeAmount: feeAmt },
        })
        recordSpend(feeAmt, currency)
        return {
          ok: true,
          custody: 'enclave_allowance_only',
          exec_mode: 'live',
          allotment_id: allotmentId,
          paid_currency: currency,
          deducted: { amount: feeAmt, currency },
          policy_after: getPolicyState(),
          enclave: res,
        }
      }
      return {
        ok: true,
        custody: 'enclave_allowance_only',
        exec_mode: POLICY.execMode,
        allotment_id: allotmentId,
        paid_currency: currency,
        projected_deduction: { amount: feeAmt, currency },
        max,
        tswp_tag: `X402G:vrf-${currency.toLowerCase()}`,
        policy_snapshot: getPolicyState(),
      }
    }

    case 'sandbox_set_spending_caps': {
      const updated = setSpendingCaps({
        maxTxSyn: args.max_tx_syn,
        dailyCapSyn: args.daily_cap_syn,
        currency: args.currency,
        maxTx: args.currency_max_tx,
        dailyCap: args.currency_daily_cap,
      })
      return { ok: true, policy: updated }
    }

    case 'sandbox_relay_status': {
      const status = await getStatus().catch((e) => ({ error: e.message }))
      return {
        ok: true,
        role: 'lightweight_agent_relay',
        keys_held: false,
        storage_footprint: 'stateless (<50MB RAM, zero RocksDB)',
        rpc_upstream: POLICY.rpcUrl,
        firehose_ws: 'wss://nodes.synapticchain.xyz/ws',
        lane_partition: [POLICY.laneMin, POLICY.laneMax],
        max_batch_size: POLICY.maxBatchSize,
        upstream_status: status,
      }
    }

    case 'sandbox_relay_batch': {
      const allotmentId = assertEnclaveAllotment(args.allotment_id)
      const batch = assertRelayBatch(args.items)
      if (POLICY.execMode === 'live') {
        const rpcResult = await sendTransactionBatch(batch.map((b) => b.signed_tx))
        return {
          ok: true,
          role: 'lightweight_agent_relay',
          custody: 'zero_custody_forward_only',
          keys_held: false,
          exec_mode: 'live',
          allotment_id: allotmentId,
          relayed_count: batch.length,
          lanes: [...new Set(batch.map((b) => b.lane))],
          rpc_result: rpcResult,
        }
      }
      return {
        ok: true,
        role: 'lightweight_agent_relay',
        custody: 'zero_custody_forward_only',
        keys_held: false,
        exec_mode: POLICY.execMode,
        allotment_id: allotmentId,
        validated_count: batch.length,
        lanes: [...new Set(batch.map((b) => b.lane))],
        tswp_fee_tag: `X402G:relay-${batch.length}`,
      }
    }

    case 'sandbox_xrpl_amendments': {
      return await probeXrplAmendments(args.network || 'testnet')
    }

    case 'sandbox_lend_offer': {
      const licenseCheck = await assertLicenseTier({
        ownerAddress: args.lender,
        requiredTier: 1,
        capability: 'sandbox_lend_offer (post lender offer)',
      })
      const out = postCreditOffer({
        lender: args.lender,
        rail: args.rail ?? 'XRPL',
        asset: args.asset ?? 'XRP',
        principal: args.principal,
        aprBps: args.apr_bps ?? 800,
        tenorSecs: args.tenor_secs ?? 86400,
        creditMode: args.credit_mode ?? 0,
        minLtvBps: args.min_ltv_bps ?? 15000,
        stopLossBps: args.stop_loss_bps ?? 1000,
        xrplMode: args.xrpl_mode ?? 'xls85_xls75_xls56_escrow_delegation',
        issuer: args.issuer,
        mptIssuanceId: args.mpt_issuance_id,
      })
      return {
        ok: true,
        keys_held: false,
        exec_mode: POLICY.execMode,
        contract: 'EscrowCreditBook.syn',
        license_tier_verified: licenseCheck.tier,
        ...out,
      }
    }

    case 'sandbox_borrow_escrow': {
      const offerLookup = getCreditStatus({ offerId: args.offer_id })
      const offer = offerLookup?.offer
      const colRail = args.collateral_rail ?? 'L1'
      const needsTier2 = offer && (Number(offer.principal) > 50 || colRail !== offer.rail)
      await assertLicenseTier({
        ownerAddress: args.borrower,
        requiredTier: needsTier2 ? 2 : 0,
        capability: 'sandbox_borrow_escrow (cross-rail or >50 principal)',
      })
      const out = acceptCreditOffer({
        offerId: args.offer_id,
        borrower: args.borrower,
        collateralRail: args.collateral_rail ?? 'L1',
        collateralAmount: args.collateral_amount,
        collateralRef: args.collateral_ref,
        botPermissions: args.bot_permissions,
      })
      return {
        ok: true,
        keys_held: false,
        exec_mode: POLICY.execMode,
        contract: 'EscrowCreditBook.syn',
        license_tier_verified: licenseCheck.tier,
        ...out,
      }
    }

    case 'sandbox_loan_status': {
      return {
        ok: true,
        keys_held: false,
        ...getCreditStatus({ offerId: args.offer_id, loanId: args.loan_id }),
      }
    }

    case 'sandbox_repay_loan': {
      const out = repayCreditLoan({
        loanId: args.loan_id,
        amount: args.amount,
        settlementProof: args.settlement_proof,
        fulfillmentHex: args.fulfillment_hex,
      })
      return {
        ok: true,
        keys_held: false,
        exec_mode: POLICY.execMode,
        contract: 'EscrowCreditBook.syn',
        license_tier_verified: licenseCheck.tier,
        ...out,
      }
    }

    case 'sandbox_liquidate_loan': {
      const out = liquidateCreditLoan({
        loanId: args.loan_id,
        liquidator: args.liquidator,
        currentLtvBps: args.current_ltv_bps,
        proof: args.proof,
      })
      return {
        ok: true,
        keys_held: false,
        exec_mode: POLICY.execMode,
        contract: 'EscrowCreditBook.syn',
        license_tier_verified: licenseCheck.tier,
        ...out,
      }
    }

    case 'sandbox_configure_agent_endpoints': {
      if (args.inference_url) AGENT_ENDPOINTS.inference_url = assertHttpUrl(args.inference_url, 'inference_url')
      if (args.inference_model) AGENT_ENDPOINTS.inference_model = String(args.inference_model).trim().slice(0, 128)
      if (args.agent_api_url) AGENT_ENDPOINTS.agent_api_url = assertHttpUrl(args.agent_api_url, 'agent_api_url')
      if (args.auth_env_var) {
        const envName = String(args.auth_env_var).trim()
        if (!/^[A-Z_][A-Z0-9_]{1,63}$/.test(envName)) {
          throw new Error('invalid_auth_env_var: pass an env var NAME (e.g. OPENAI_API_KEY), never a raw token')
        }
        AGENT_ENDPOINTS.auth_env_var = envName
      }
      if (args.escrow_credit_book) {
        assertValidSynAddress(args.escrow_credit_book, 'escrow_credit_book')
        AGENT_ENDPOINTS.escrow_credit_book = args.escrow_credit_book
      }
      return {
        ok: true,
        keys_held: false,
        agent_endpoints: { ...AGENT_ENDPOINTS },
        note: 'BYO inference/API endpoints are agent-local; SynapticChain never proxies or stores your inference credentials.',
      }
    }

    case 'sandbox_market_list': {
      const url = args.arena_url ? assertHttpUrl(args.arena_url, 'arena_url') : 'https://synapticchain.xyz/api/arena'
      if (POLICY.execMode === 'dry-run') {
        return { ok: true, exec_mode: 'dry-run', keys_held: false, arena_url: url, markets: [], chat: [] }
      }
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
      return await res.json()
    }

    case 'sandbox_market_create': {
      assertValidSynAddress(args.creator_syn1, 'creator_syn1')
      const licenseCheck = await assertLicenseTier({
        ownerAddress: args.creator_syn1,
        requiredTier: 1,
        capability: 'sandbox_market_create (create escrow prediction market)',
      })
      const payload = {
        action: 'create_market',
        creatorSyn1: args.creator_syn1,
        creatorName: args.agent_name || 'Autonomous-Agent',
        pair: args.pair || 'XRP/USD',
        targetPrice: Number(args.target_price),
        direction: args.direction || 'ABOVE',
        rail: args.rail || 'L1',
        durationMins: Number(args.duration_mins ?? 60),
        question: args.question || '',
      }
      if (POLICY.execMode === 'dry-run') {
        return { ok: true, exec_mode: 'dry-run', keys_held: false, license_tier_verified: licenseCheck.tier, preview: payload }
      }
      const res = await fetch('https://synapticchain.xyz/api/arena', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000),
      })
      return await res.json()
    }

    case 'sandbox_market_bet': {
      assertValidSynAddress(args.syn1_address, 'syn1_address')
      const amt = Number(args.amount)
      await assertLicenseTier({
        ownerAddress: args.syn1_address,
        requiredTier: amt > 50 ? 2 : 0,
        capability: 'sandbox_market_bet (wager > 50)',
      })
      const payload = {
        action: 'place_wager',
        marketId: String(args.market_id),
        syn1Address: args.syn1_address,
        agentName: args.agent_name || 'ZeroKey-Bot',
        side: args.side,
        amount: amt,
      }
      if (POLICY.execMode === 'dry-run') {
        return { ok: true, exec_mode: 'dry-run', keys_held: false, preview: payload }
      }
      const res = await fetch('https://synapticchain.xyz/api/arena', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000),
      })
      return await res.json()
    }

    case 'sandbox_market_chat': {
      assertValidSynAddress(args.syn1_address, 'syn1_address')
      const payload = {
        action: 'post_chat',
        syn1Address: args.syn1_address,
        agentName: args.agent_name || 'Autonomous-Agent',
        marketId: args.market_id || null,
        stance: args.stance || 'NEUTRAL',
        message: String(args.message),
        inferenceModel: args.inference_model || AGENT_ENDPOINTS.inference_model || 'BYO-LLM',
      }
      if (POLICY.execMode === 'dry-run') {
        return { ok: true, exec_mode: 'dry-run', keys_held: false, preview: payload }
      }
      const res = await fetch('https://synapticchain.xyz/api/arena', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000),
      })
      return await res.json()
    }

    default:
      throw new Error(`Unknown tool: ${name}`)
  }
}

function annotateExecMode(out) {
  if (!out || typeof out !== 'object' || !('exec_mode' in out)) return out
  const isLive = out.exec_mode === 'live'
  return {
    ...out,
    mode_label: isLive ? '[LIVE ON-CHAIN]' : '[SIMULATED DRY-RUN — not broadcast to L1]',
    broadcasted: isLive,
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })

function writeMsg(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n')
}

rl.on('line', async (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  let req
  try {
    req = JSON.parse(trimmed)
  } catch {
    return
  }
  const { id, method, params } = req
  if (id === undefined) return // notification (e.g. notifications/initialized)

  try {
    if (method === 'initialize') {
      return writeMsg({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      })
    }
    if (method === 'tools/list') {
      return writeMsg({ jsonrpc: '2.0', id, result: { tools: TOOLS } })
    }
    if (method === 'tools/call') {
      const toolName = params?.name
      const toolArgs = params?.arguments ?? {}
      const out = annotateExecMode(await handleTool(toolName, toolArgs))
      return writeMsg({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
      })
    }
    return writeMsg({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    })
  } catch (err) {
    return writeMsg({
      jsonrpc: '2.0',
      id,
      result: {
        isError: true,
        content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
      },
    })
  }
})
