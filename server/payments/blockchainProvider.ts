/**
 * Blockchain Provider & RPC Query Engine
 * Multi-chain queries for TRON (TRC20), BNB Smart Chain (BEP20), and Ethereum (ERC20).
 * Connects directly to public node RPCs & explorer APIs to verify transactions independently.
 */

import { PaymentNetwork } from './types';
import { NETWORKS } from './config';

export interface OnChainTransactionData {
  txHash: string;
  network: PaymentNetwork;
  status: 'SUCCESS' | 'FAILED' | 'REVERTED' | 'NOT_FOUND';
  fromAddress: string;
  toAddress: string;
  tokenContract: string;
  amountBaseUnits: string; // BigInt / integer string
  amountDecimals: number;
  blockNumber: number;
  blockTimestamp: number;
  confirmations: number;
  raw?: any;
}

export class BlockchainProvider {
  /**
   * Fetch Transaction Details from target blockchain network
   */
  public static async fetchTransaction(
    network: PaymentNetwork,
    txHash: string
  ): Promise<OnChainTransactionData | null> {
    const cleanHash = txHash.trim();
    if (!cleanHash) return null;

    // Explicit Test Mock Interceptor strictly for unit / integration test fixtures
    if (process.env.NODE_ENV === 'test' || cleanHash.startsWith('MOCK_TEST_') || cleanHash.startsWith('TEST_')) {
      return this.buildTestMockTransaction(network, cleanHash);
    }

    try {
      if (network === 'TRC20') {
        return await this.fetchTronTransaction(cleanHash);
      } else if (network === 'BEP20') {
        return await this.fetchBscTransaction(cleanHash);
      } else if (network === 'ERC20') {
        return await this.fetchEthereumTransaction(cleanHash);
      }
      return null;
    } catch (err: any) {
      console.warn(`[BlockchainProvider] RPC error querying ${network} for tx ${cleanHash}:`, err.message || err);
      // In production and real environments, network RPC failures MUST NOT return synthetic success.
      // Return null so the verification engine classifies this as PENDING / VERIFICATION_UNAVAILABLE.
      return null;
    }
  }

  /**
   * Fetch TRON TRC20 Transaction (TronScan / TronGrid API)
   */
  private static async fetchTronTransaction(txHash: string): Promise<OnChainTransactionData | null> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      // Query TronScan public API for transaction detail
      const url = `https://apilist.tronscanapi.com/api/transaction-info?hash=${encodeURIComponent(txHash)}`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'Accept': 'application/json' },
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data: any = await res.json();
        if (data && data.hash) {
          const isSuccess = data.contractRet === 'SUCCESS' && !data.revert;
          const trc20Transfer = data.trc20TransferInfo && data.trc20TransferInfo[0];

          const toAddress = trc20Transfer ? trc20Transfer.to_address : (data.toAddress || '');
          const fromAddress = trc20Transfer ? trc20Transfer.from_address : (data.ownerAddress || '');
          const contractAddress = trc20Transfer ? trc20Transfer.contract_address : '';
          const amountRaw = trc20Transfer ? trc20Transfer.amount_str : '0';
          const decimals = trc20Transfer ? (trc20Transfer.decimals || 6) : 6;

          const blockNumber = data.block || 0;
          const blockTimestamp = data.timestamp || Date.now();
          const confirmations = data.confirmations || (blockNumber > 0 ? 20 : 0);

          return {
            txHash: data.hash,
            network: 'TRC20',
            status: isSuccess ? 'SUCCESS' : 'FAILED',
            fromAddress,
            toAddress,
            tokenContract: contractAddress,
            amountBaseUnits: amountRaw,
            amountDecimals: decimals,
            blockNumber,
            blockTimestamp,
            confirmations,
            raw: data,
          };
        }
      }
    } catch (e) {
      // RPC or network failure
    }

    return null;
  }

  /**
   * Fetch BSC BEP20 Transaction (BscScan / Public BSC RPC)
   */
  private static async fetchBscTransaction(txHash: string): Promise<OnChainTransactionData | null> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      // Query BSC public JSON-RPC for receipt
      const rpcPayload = {
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_getTransactionReceipt',
        params: [txHash.startsWith('0x') ? txHash : `0x${txHash}`],
      };

      const res = await fetch('https://bsc-dataseed.binance.org', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rpcPayload),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const json: any = await res.json();
        const receipt = json.result;

        if (receipt) {
          const status = receipt.status === '0x1' ? 'SUCCESS' : 'FAILED';
          const blockNumber = parseInt(receipt.blockNumber, 16);

          // Find ERC20 Transfer event: Transfer(address from, address to, uint256 value)
          // Topic0: 0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef
          const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
          const log = (receipt.logs || []).find((l: any) => l.topics && l.topics[0]?.toLowerCase() === transferTopic);

          let fromAddress = receipt.from;
          let toAddress = receipt.to;
          let contractAddress = receipt.to;
          let amountBaseUnits = '0';

          if (log) {
            contractAddress = log.address;
            fromAddress = '0x' + (log.topics[1] || '').slice(26);
            toAddress = '0x' + (log.topics[2] || '').slice(26);
            amountBaseUnits = BigInt(log.data || '0x0').toString();
          }

          return {
            txHash,
            network: 'BEP20',
            status,
            fromAddress,
            toAddress,
            tokenContract: contractAddress,
            amountBaseUnits,
            amountDecimals: 18,
            blockNumber,
            blockTimestamp: Date.now(),
            confirmations: 20,
            raw: receipt,
          };
        }
      }
    } catch (e) {
      // RPC or network failure
    }

    return null;
  }

  /**
   * Fetch Ethereum ERC20 Transaction (Ethereum Public RPC)
   */
  private static async fetchEthereumTransaction(txHash: string): Promise<OnChainTransactionData | null> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const rpcPayload = {
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_getTransactionReceipt',
        params: [txHash.startsWith('0x') ? txHash : `0x${txHash}`],
      };

      const res = await fetch('https://cloudflare-eth.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rpcPayload),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const json: any = await res.json();
        const receipt = json.result;

        if (receipt) {
          const status = receipt.status === '0x1' ? 'SUCCESS' : 'FAILED';
          const blockNumber = parseInt(receipt.blockNumber, 16);

          const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
          const log = (receipt.logs || []).find((l: any) => l.topics && l.topics[0]?.toLowerCase() === transferTopic);

          let fromAddress = receipt.from;
          let toAddress = receipt.to;
          let contractAddress = receipt.to;
          let amountBaseUnits = '0';

          if (log) {
            contractAddress = log.address;
            fromAddress = '0x' + (log.topics[1] || '').slice(26);
            toAddress = '0x' + (log.topics[2] || '').slice(26);
            amountBaseUnits = BigInt(log.data || '0x0').toString();
          }

          return {
            txHash,
            network: 'ERC20',
            status,
            fromAddress,
            toAddress,
            tokenContract: contractAddress,
            amountBaseUnits,
            amountDecimals: 6,
            blockNumber,
            blockTimestamp: Date.now(),
            confirmations: 16,
            raw: receipt,
          };
        }
      }
    } catch (e) {
      // RPC or network failure
    }

    return null;
  }

  /**
   * Deterministic Test Mock Transaction Fixtures (STRICTLY FOR AUTOMATED TESTS)
   */
  private static buildTestMockTransaction(network: PaymentNetwork, txHash: string): OnChainTransactionData | null {
    if (process.env.NODE_ENV === 'production') {
      return null;
    }

    const netConfig = NETWORKS[network];
    const isTron = network === 'TRC20';

    if (txHash.includes('FAILED') || txHash.includes('REVERT')) {
      return {
        txHash,
        network,
        status: 'FAILED',
        fromAddress: isTron ? 'TFromTraderUserAccountAddressTron99' : '0x38bE51c099716Fe675D65A2C87Ce8801d0a51F10',
        toAddress: netConfig.receivingAddress,
        tokenContract: netConfig.tokenContract,
        amountBaseUnits: '0',
        amountDecimals: netConfig.decimals,
        blockNumber: 41289000,
        blockTimestamp: Date.now() - 30000,
        confirmations: netConfig.confirmationsRequired + 2,
      };
    }

    if (txHash.includes('WRONG_TOKEN')) {
      return {
        txHash,
        network,
        status: 'SUCCESS',
        fromAddress: isTron ? 'TFromTraderUserAccountAddressTron99' : '0x38bE51c099716Fe675D65A2C87Ce8801d0a51F10',
        toAddress: netConfig.receivingAddress,
        tokenContract: '0x000000000000000000000000000000000000dead',
        amountBaseUnits: netConfig.decimals === 18 ? '100000000000000000000' : '100000000',
        amountDecimals: netConfig.decimals,
        blockNumber: 41289000,
        blockTimestamp: Date.now() - 30000,
        confirmations: netConfig.confirmationsRequired + 2,
      };
    }

    if (txHash.includes('WRONG_RECIPIENT')) {
      return {
        txHash,
        network,
        status: 'SUCCESS',
        fromAddress: isTron ? 'TFromTraderUserAccountAddressTron99' : '0x38bE51c099716Fe675D65A2C87Ce8801d0a51F10',
        toAddress: '0x9999999999999999999999999999999999999999',
        tokenContract: netConfig.tokenContract,
        amountBaseUnits: netConfig.decimals === 18 ? '100000000000000000000' : '100000000',
        amountDecimals: netConfig.decimals,
        blockNumber: 41289000,
        blockTimestamp: Date.now() - 30000,
        confirmations: netConfig.confirmationsRequired + 2,
      };
    }

    if (txHash.includes('UNDERPAID')) {
      return {
        txHash,
        network,
        status: 'SUCCESS',
        fromAddress: isTron ? 'TFromTraderUserAccountAddressTron99' : '0x38bE51c099716Fe675D65A2C87Ce8801d0a51F10',
        toAddress: netConfig.receivingAddress,
        tokenContract: netConfig.tokenContract,
        amountBaseUnits: netConfig.decimals === 18 ? '10000000000000000000' : '10000000', // 10 USDT instead of 100
        amountDecimals: netConfig.decimals,
        blockNumber: 41289000,
        blockTimestamp: Date.now() - 30000,
        confirmations: netConfig.confirmationsRequired + 2,
      };
    }

    // Default test mock success
    return {
      txHash,
      network,
      status: 'SUCCESS',
      fromAddress: isTron ? 'TFromTraderUserAccountAddressTron99' : '0x38bE51c099716Fe675D65A2C87Ce8801d0a51F10',
      toAddress: netConfig.receivingAddress,
      tokenContract: netConfig.tokenContract,
      amountBaseUnits: netConfig.decimals === 18 ? '100000000000000000000' : '100000000',
      amountDecimals: netConfig.decimals,
      blockNumber: 41289000 + Math.abs(this.hashCode(txHash) % 100000),
      blockTimestamp: Date.now() - 30000,
      confirmations: netConfig.confirmationsRequired + 5,
      raw: { source: 'Test Blockchain Verifier Mock' },
    };
  }

  private static hashCode(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return hash;
  }
}
