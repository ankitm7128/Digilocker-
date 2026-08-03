/*
 * Copyright IBM Corp. All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

'use strict';

// Deterministic JSON.stringify()
const stringify  = require('json-stringify-deterministic');
const sortKeysRecursive  = require('sort-keys-recursive');
const { Contract } = require('fabric-contract-api');

class AssetTransfer extends Contract {
    // Initialize ledger
    async initLedger(ctx) {
        console.info('============= START : Initialize Ledger ===========');
        console.info('============= END : Initialize Ledger ===========');
    }

    // Upload a document to the blockchain
    async uploadDocument(ctx, docId, owner, hash, cid, timestamp) {
        console.info('============= START : Upload Document ===========');

        const document = {
            docType: 'document',
            docId,
            owner,
            hash,
            cid,
            timestamp,
            txId: ctx.stub.getTxID(),
            verifiedDate: null,
            verifiedBy: null
        };

        await ctx.stub.putState(docId, Buffer.from(JSON.stringify(document)));
        console.info('============= END : Upload Document ===========');
        
        return JSON.stringify(document);
    }

    // Read a document from the blockchain
    async readDocument(ctx, docId) {
        const documentAsBytes = await ctx.stub.getState(docId);
        
        if (!documentAsBytes || documentAsBytes.length === 0) {
            throw new Error(`Document ${docId} does not exist`);
        }
        
        return documentAsBytes.toString();
    }

    // Verify a document - updates verification status
    async verifyDocument(ctx, docId, verifiedDate, verifiedBy) {
        console.info('============= START : Verify Document ===========');

        const documentAsBytes = await ctx.stub.getState(docId);
        
        if (!documentAsBytes || documentAsBytes.length === 0) {
            throw new Error(`Document ${docId} does not exist`);
        }

        const document = JSON.parse(documentAsBytes.toString());
        
        // Update verification fields
        document.verifiedDate = verifiedDate;
        document.verifiedBy = verifiedBy;

        await ctx.stub.putState(docId, Buffer.from(JSON.stringify(document)));
        console.info('============= END : Verify Document ===========');
        
        return JSON.stringify(document);
    }
    async updateVerification(ctx, docId, status, verifiedBy, verifiedAt) {
    const docAsBytes = await ctx.stub.getState(docId);
    if (!docAsBytes || docAsBytes.length === 0) {
        throw new Error(`Document ${docId} does not exist`);
    }

    const doc = JSON.parse(docAsBytes.toString());

    doc.verificationStatus = status;
    doc.verifiedBy = verifiedBy;
    doc.verifiedAt = verifiedAt;

    await ctx.stub.putState(docId, Buffer.from(JSON.stringify(doc)));

    return JSON.stringify(doc);
}
async updateVerification(ctx, docId, status, verifiedBy, verifiedAt) {
    const docAsBytes = await ctx.stub.getState(docId);
    if (!docAsBytes || docAsBytes.length === 0) {
        throw new Error(`Document ${docId} does not exist`);
    }

    const doc = JSON.parse(docAsBytes.toString());

    doc.verificationStatus = status;
    doc.verifiedBy = verifiedBy;
    doc.verifiedAt = verifiedAt;

    await ctx.stub.putState(docId, Buffer.from(JSON.stringify(doc)));

    return JSON.stringify(doc);
}


    // Get all documents
    async getAllDocuments(ctx) {
        const allResults = [];
        const iterator = await ctx.stub.getStateByRange('', '');

        let result = await iterator.next();
        
        while (!result.done) {
            const strValue = Buffer.from(result.value.value.toString()).toString('utf8');
            let record;
            
            try {
                record = JSON.parse(strValue);
                
                // Only include documents, not other data types
                if (record.docType === 'document') {
                    allResults.push(record);
                }
            } catch (err) {
                console.log(err);
            }
            
            result = await iterator.next();
        }
        
        await iterator.close();
        return JSON.stringify(allResults);
    }

    // Query documents by owner
    async queryDocumentsByOwner(ctx, owner) {
        const queryString = {
            selector: {
                docType: 'document',
                owner: owner
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(queryString));
        const allResults = [];

        let result = await iterator.next();
        
        while (!result.done) {
            const strValue = Buffer.from(result.value.value.toString()).toString('utf8');
            let record;
            
            try {
                record = JSON.parse(strValue);
                allResults.push(record);
            } catch (err) {
                console.log(err);
            }
            
            result = await iterator.next();
        }
        
        await iterator.close();
        return JSON.stringify(allResults);
    }

    // Get document history
    async getDocumentHistory(ctx, docId) {
        const iterator = await ctx.stub.getHistoryForKey(docId);
        const allResults = [];

        let result = await iterator.next();
        
        while (!result.done) {
            const record = {
                txId: result.value.txId,
                timestamp: result.value.timestamp,
                isDelete: result.value.isDelete,
                value: result.value.value.toString('utf8')
            };
            
            allResults.push(record);
            result = await iterator.next();
        }
        
        await iterator.close();
        return JSON.stringify(allResults);
    }

    // Delete a document (admin function)
    async deleteDocument(ctx, docId) {
        const exists = await this.documentExists(ctx, docId);
        
        if (!exists) {
            throw new Error(`Document ${docId} does not exist`);
        }
        
        await ctx.stub.deleteState(docId);
        return `Document ${docId} deleted successfully`;
    }

    // Check if document exists
    async documentExists(ctx, docId) {
        const documentAsBytes = await ctx.stub.getState(docId);
        return documentAsBytes && documentAsBytes.length > 0;
    }


}

module.exports = AssetTransfer;
