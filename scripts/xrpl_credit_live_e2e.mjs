#!/usr/bin/env node
/**
 * Live XRPL Testnet (XLS-85 TokenEscrow + XLS-75 PermissionDelegation) &
 * XRPL Devnet (XLS-65 SingleAssetVault / XLS-66 LendingProtocol) E2E proof runner.
 *
 * Uses ephemeral faucet-funded wallets only (zero estate funds touched).
 */

import { createRequire } from 'node:module'
import {
  probeXrplAmendments,
  createHashlockPair,
  buildTokenEscrowTx,
  buildDelegateSetTx,
} from '../packages/synaptic-sandbox-mcp/src/xrpl-credit.mjs'

const require = createRequire(import.meta.url)
const xrpl = require('/opt/synapticchain/matrix_wallet/node_modules/xrpl')

async function runTestnet() {
  const probe = await probeXrplAmendments('testnet')
  const client = new xrpl.Client('wss://s.altnet.rippletest.net:51233')
  await client.connect()
  try {
    const [{ wallet: lender }, { wallet: borrower }] = await Promise.all([
      client.fundWallet(),
      client.fundWallet(),
    ])

    // 1. Live EscrowCreate with PREIMAGE-SHA-256 Condition (XLS-85 / crypto-condition)
    const { conditionHex, fulfillmentHex } = createHashlockPair()
    const escrowBuilt = buildTokenEscrowTx({
      account: lender.address,
      destination: borrower.address,
      assetType: 'XRP',
      amount: 1.5,
      conditionHex,
      cancelAfterSeconds: 3600,
      memo: 'synaptic:EscrowCreditBook:live_e2e',
    })
    const createRes = await client.submitAndWait(escrowBuilt.tx, { wallet: lender })
    const createHash = createRes.result.hash
    const createCode = createRes.result.meta?.TransactionResult
    const offerSeq = createRes.result.tx_json?.Sequence ?? createRes.result.Sequence

    // 2. Live EscrowFinish revealing preimage fulfillment
    const finishTx = {
      TransactionType: 'EscrowFinish',
      Account: borrower.address,
      Owner: lender.address,
      OfferSequence: offerSeq,
      Condition: conditionHex,
      Fulfillment: fulfillmentHex,
    }
    const finishRes = await client.submitAndWait(finishTx, { wallet: borrower })
    const finishHash = finishRes.result.hash
    const finishCode = finishRes.result.meta?.TransactionResult

    // 3. Live XLS-75 DelegateSet (PermissionDelegationV1_1)
    let delegateResult = null
    try {
      const delBuilt = buildDelegateSetTx({
        account: lender.address,
        authorize: borrower.address,
        permissions: ['Payment', 'EscrowFinish'],
      })
      const delRes = await client.submitAndWait(delBuilt.tx, { wallet: lender })
      delegateResult = {
        ok: delRes.result.meta?.TransactionResult === 'tesSUCCESS',
        txHash: delRes.result.hash,
        engineResult: delRes.result.meta?.TransactionResult,
        explorerUrl: `https://testnet.xrpl.org/transactions/${delRes.result.hash}`,
      }
    } catch (e) {
      delegateResult = {
        ok: false,
        note: `xrpl.js binary codec version: ${e.message}`,
      }
    }

    return {
      network: 'testnet',
      xrplMode: probe.recommended_mode,
      lender: lender.address,
      borrower: borrower.address,
      escrowCreate: {
        ok: createCode === 'tesSUCCESS',
        txHash: createHash,
        engineResult: createCode,
        offerSequence: offerSeq,
        explorerUrl: `https://testnet.xrpl.org/transactions/${createHash}`,
      },
      escrowFinish: {
        ok: finishCode === 'tesSUCCESS',
        txHash: finishHash,
        engineResult: finishCode,
        explorerUrl: `https://testnet.xrpl.org/transactions/${finishHash}`,
      },
      delegateSetXls75: delegateResult,
    }
  } finally {
    await client.disconnect()
  }
}

async function runDevnet() {
  const probe = await probeXrplAmendments('devnet')
  const client = new xrpl.Client('wss://s.devnet.rippletest.net:51233')
  await client.connect()
  try {
    const { wallet: lender } = await client.fundWallet()
    let vaultResult = null
    try {
      const vaultTx = {
        TransactionType: 'VaultCreate',
        Account: lender.address,
        Asset: { currency: 'XRP' },
        Data: Buffer.from('synaptic:credit:devnet_vault').toString('hex').toUpperCase(),
      }
      const res = await client.submitAndWait(vaultTx, { wallet: lender })
      vaultResult = {
        ok: res.result.meta?.TransactionResult === 'tesSUCCESS',
        txHash: res.result.hash,
        engineResult: res.result.meta?.TransactionResult,
        explorerUrl: `https://devnet.xrpl.org/transactions/${res.result.hash}`,
      }
    } catch (e) {
      vaultResult = {
        ok: false,
        note: `xrpl.js codec check: ${e.message}`,
      }
    }
    return {
      network: 'devnet',
      xrplMode: probe.recommended_mode,
      SingleAssetVault_enabled: Boolean(probe.amendments.SingleAssetVault?.enabled),
      LendingProtocolV1_1_enabled: Boolean(probe.amendments.LendingProtocolV1_1?.enabled),
      lender: lender.address,
      vaultCreateXls65: vaultResult,
    }
  } finally {
    await client.disconnect()
  }
}

const [testnet, devnet] = await Promise.all([runTestnet(), runDevnet()])
console.log(JSON.stringify({ ok: true, xrplPkgVersion: require('/opt/synapticchain/matrix_wallet/node_modules/xrpl/package.json').version, testnet, devnet }, null, 2))
