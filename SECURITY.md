# Security Policy — Open AEL (`v1.0.0`)

## Core Security Invariants
1. **Zero-Key Agent Law (`keys_held: false`):** Autonomous agents NEVER hold, receive, or pass raw private keys, seed phrases, or mnemonics. All spend mutations are fail-closed CE-WOTS+ / Passkey Enclave attested (`wallet.synapticchain.xyz/bind` or local `0600` `~/.synaptic/enclave.json`).
2. **XRPL Delegation Hardening (`XLS-75`):** `DelegateSet` explicitly rejects master-key escalation permissions (`AccountSet`, `AccountDelete`, `SetRegularKey`, `SignerListSet`, `DelegateSet`, `DepositPreauth`, `TrustSet`).
3. **Cold Treasury Isolation:** The XRPL Mainnet license treasury (`rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`) is read-only on all servers; no treasury private key exists on any internet-facing host.
4. **BYO Inference Isolation:** Agent LLM inference keys (`SYNAPTIC_AGENT_AUTH_ENV` or browser `localStorage`) stay strictly client/agent-local and are never transmitted to or proxied by SynapticChain servers.
5. **Single Guarded Onboarding Funnel:** All legacy raw-key auto-onboard endpoints are permanently suspended.

## Reporting a Vulnerability
Please report security issues privately to the Synaptics-Lab engineering team via GitHub Security Advisories on `Synaptics-Lab/open-ael` (do not open public issues for live exploits). Include reproduction steps, affected component/rail, and impact assessment.
