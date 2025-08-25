import { describe, it, expect, beforeEach } from 'vitest';
import { Clarinet, Tx, Chain, Account, types } from '@hirosystems/clarinet-js-sdk';

const CONTRACT_NAME = 'cbdc';

describe('CBDC Contract Tests', () => {
  let chain;
  let accounts;
  let deployer;
  let user1;
  let user2;

  beforeEach(async () => {
    const clarinet = await Clarinet.new();
    chain = clarinet.chain;
    accounts = clarinet.accounts;
    deployer = accounts.get('deployer');
    user1 = accounts.get('wallet_1');
    user2 = accounts.get('wallet_2');
  });

  describe('Token Metadata', () => {
    it('should return correct token name', () => {
      const block = chain.mineBlock([
        Tx.contractCall(CONTRACT_NAME, 'get-name', [], deployer.address)
      ]);
      
      expect(block.receipts[0].result).toEqual('(ok "Digital Dollar")');
    });

    it('should return correct token symbol', () => {
      const block = chain.mineBlock([
        Tx.contractCall(CONTRACT_NAME, 'get-symbol', [], deployer.address)
      ]);
      
      expect(block.receipts[0].result).toEqual('(ok "CBDC-USD")');
    });

    it('should return correct decimals', () => {
      const block = chain.mineBlock([
        Tx.contractCall(CONTRACT_NAME, 'get-decimals', [], deployer.address)
      ]);
      
      expect(block.receipts[0].result).toEqual('(ok u8)');
    });
  });

  describe('Authorization', () => {
    it('should allow deployer to add operators', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'add-operator', 
          [types.principal(user1.address)], 
          deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('(ok true)');
    });

    it('should not allow non-owner to add operators', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'add-operator', 
          [types.principal(user2.address)], 
          user1.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('(err u100)'); // err-owner-only
    });

    it('should check operator status correctly', () => {
      // First add user1 as operator
      chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'add-operator', 
          [types.principal(user1.address)], 
          deployer.address
        )
      ]);

      // Check if user1 is operator
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'is-operator', 
          [types.principal(user1.address)], 
          deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('true');
    });
  });

  describe('Minting', () => {
    it('should allow authorized operator to mint tokens', () => {
      const mintAmount = 1000000000; // 10 CBDC with 8 decimals
      
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'mint', 
          [types.principal(user1.address), types.uint(mintAmount)], 
          deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual(`(ok u${mintAmount})`);
    });

    it('should update balance after minting', () => {
      const mintAmount = 1000000000;
      
      // Mint tokens
      chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'mint', 
          [types.principal(user1.address), types.uint(mintAmount)], 
          deployer.address
        )
      ]);

      // Check balance
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'get-balance', 
          [types.principal(user1.address)], 
          deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual(`(ok u${mintAmount})`);
    });

    it('should not allow non-operator to mint', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'mint', 
          [types.principal(user1.address), types.uint(1000000000)], 
          user1.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('(err u100)'); // err-owner-only
    });
  });

  describe('Account Management', () => {
    it('should allow freezing accounts', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'freeze-account', 
          [types.principal(user1.address)], 
          deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('(ok true)');
    });

    it('should check frozen status correctly', () => {
      // First freeze account
      chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'freeze-account', 
          [types.principal(user1.address)], 
          deployer.address
        )
      ]);

      // Check frozen status
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'is-frozen', 
          [types.principal(user1.address)], 
          deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('true');
    });

    it('should allow blacklisting accounts', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'blacklist-account', 
          [types.principal(user1.address)], 
          deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('(ok true)');
    });
  });

  describe('Day Management', () => {
    it('should allow advancing day', () => {
      const block = chain.mineBlock([
        Tx.contractCall(CONTRACT_NAME, 'advance-day', [], deployer.address)
      ]);
      
      expect(block.receipts[0].result).toEqual('(ok u2)'); // Should advance from u1 to u2
    });

    it('should not allow non-operator to advance day', () => {
      const block = chain.mineBlock([
        Tx.contractCall(CONTRACT_NAME, 'advance-day', [], user1.address)
      ]);
      
      expect(block.receipts[0].result).toEqual('(err u100)'); // err-owner-only
    });
  });

  describe('Transfers', () => {
    beforeEach(() => {
      // Mint tokens to user1 for transfer tests
      chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'mint', 
          [types.principal(user1.address), types.uint(1000000000)], 
          deployer.address
        )
      ]);
    });

    it('should allow valid transfers', () => {
      const transferAmount = 100000000; // 1 CBDC
      
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'transfer', 
          [
            types.uint(transferAmount),
            types.principal(user1.address),
            types.principal(user2.address),
            types.none()
          ], 
          user1.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('(ok true)');
    });

    it('should prevent transfers from frozen accounts', () => {
      const transferAmount = 100000000;
      
      // First freeze user1
      chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'freeze-account', 
          [types.principal(user1.address)], 
          deployer.address
        )
      ]);

      // Try to transfer
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'transfer', 
          [
            types.uint(transferAmount),
            types.principal(user1.address),
            types.principal(user2.address),
            types.none()
          ], 
          user1.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('(err u105)'); // err-frozen
    });

    it('should prevent zero amount transfers', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'transfer', 
          [
            types.uint(0),
            types.principal(user1.address),
            types.principal(user2.address),
            types.none()
          ], 
          user1.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('(err u103)'); // err-invalid-amount
    });
  });

  describe('Contract Control', () => {
    it('should allow contract owner to freeze contract', () => {
      const block = chain.mineBlock([
        Tx.contractCall(CONTRACT_NAME, 'freeze-contract', [], deployer.address)
      ]);
      
      expect(block.receipts[0].result).toEqual('(ok true)');
    });

    it('should check contract frozen status', () => {
      // First freeze contract
      chain.mineBlock([
        Tx.contractCall(CONTRACT_NAME, 'freeze-contract', [], deployer.address)
      ]);

      // Check status
      const block = chain.mineBlock([
        Tx.contractCall(CONTRACT_NAME, 'is-contract-frozen', [], deployer.address)
      ]);
      
      expect(block.receipts[0].result).toEqual('true');
    });

    it('should prevent minting when contract is frozen', () => {
      // First freeze contract
      chain.mineBlock([
        Tx.contractCall(CONTRACT_NAME, 'freeze-contract', [], deployer.address)
      ]);

      // Try to mint
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME, 
          'mint', 
          [types.principal(user1.address), types.uint(1000000000)], 
          deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toEqual('(err u105)'); // err-frozen
    });
  });
});