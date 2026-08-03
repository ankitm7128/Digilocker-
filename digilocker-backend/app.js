const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const { Gateway, Wallets } = require('fabric-network');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const { create } = require('ipfs-http-client');

const app = express();

app.use(cors());
app.use(express.json());

const upload = multer({ dest: 'uploads/' });
const ipfs = create({ url: 'http://127.0.0.1:5001' }); // safer than localhost


/* ===========================
   FABRIC CONNECTION
=========================== */

async function getGateway() {
    const ccpPath = path.resolve(
        __dirname,
        '../test-network/organizations/peerOrganizations/org1.example.com/connection-org1.json'
    );

    const ccp = JSON.parse(fs.readFileSync(ccpPath, 'utf8'));

    const wallet = await Wallets.newFileSystemWallet('./wallet');
    const gateway = new Gateway();

    await gateway.connect(ccp, {
        wallet,
        identity: 'appUser',
        discovery: { enabled: true }
    });

    return gateway;
}

async function getContract() {
    const gateway = await getGateway();
    const network = await gateway.getNetwork('mychannel');
    const contract = network.getContract('digilocker');
    return { contract, gateway };
}


/* ===========================
   UPLOAD DOCUMENT
=========================== */

app.post('/upload', upload.single('document'), async (req, res) => {
    let gateway;

    try {
        if (!req.file) {
            return res.status(400).json({ error: "No file uploaded" });
        }

        const fileBuffer = fs.readFileSync(req.file.path);

        // Add to IPFS
        const ipfsResult = await ipfs.add(fileBuffer);
        const cid = ipfsResult.cid.toString();

        // SHA256 hash
        const hash = crypto.createHash('sha256')
            .update(fileBuffer)
            .digest('hex');

        const timestamp = new Date().toISOString();

        const resultObj = await getContract();
        const contract = resultObj.contract;
        gateway = resultObj.gateway;

        const transaction = contract.createTransaction('uploadDocument');

        // Include verification status as "pending" initially
        await transaction.submit(
            req.body.docId,
            req.body.owner,
            hash,
            cid,
            timestamp
        );

        const txId = transaction.getTransactionId();

        // delete temp file
        fs.unlinkSync(req.file.path);

        res.json({
            docId: req.body.docId,
            owner: req.body.owner,
            cid,
            hash,
            timestamp,
            txId,
            verificationStatus: 'pending',
            verifiedBy: null,
            verifiedAt: null
        });

    } catch (err) {
        console.error("🔥 UPLOAD ERROR:", err);
        res.status(500).json({ error: err.message });
    } finally {
        if (gateway) gateway.disconnect();
    }
});


/* ===========================
   FETCH DOCUMENT
=========================== */

app.get('/fetch/:docId', async (req, res) => {
    let gateway;

    try {
        const resultObj = await getContract();
        const contract = resultObj.contract;
        gateway = resultObj.gateway;

        const result = await contract.evaluateTransaction(
            'readDocument',
            req.params.docId
        );

        const docData = JSON.parse(result.toString());
        
        // Ensure verification fields exist (for backward compatibility)
        if (!docData.verificationStatus) {
            docData.verificationStatus = 'pending';
            docData.verifiedBy = null;
            docData.verifiedAt = null;
        }

        res.json(docData);

    } catch (err) {
        console.error("🔥 FETCH ERROR:", err);
        res.status(404).json({ error: "Document not found" });
    } finally {
        if (gateway) gateway.disconnect();
    }
});
app.get('/stats', async (req, res) => {
    let gateway;

    try {
        const resultObj = await getContract();
        const contract = resultObj.contract;
        gateway = resultObj.gateway;

        const result = await contract.evaluateTransaction('getAllDocuments');
        const docs = JSON.parse(result.toString());

        const totalDocuments = docs.length;
        const verifiedDocuments = docs.filter(d => d.verificationStatus === 'verified').length;
        const pendingDocuments = totalDocuments - verifiedDocuments;

        const last24Hours = Date.now() - (24 * 60 * 60 * 1000);
        const recentUploads = docs.filter(d => 
            new Date(d.timestamp).getTime() > last24Hours
        ).length;

        res.json({
            totalDocuments,
            verifiedDocuments,
            pendingDocuments,
            recentUploads
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (gateway) gateway.disconnect();
    }
});


/* ===========================
   VERIFY DOCUMENT (CID Compare)
=========================== */

app.post('/verify', async (req, res) => {
    let gateway;

    try {
        const { docId, cid, verifiedBy } = req.body;

        if (!docId || !cid) {
            return res.status(400).json({ error: "Document ID and CID required" });
        }

        const resultObj = await getContract();
        const contract = resultObj.contract;
        gateway = resultObj.gateway;

        const result = await contract.evaluateTransaction('readDocument', docId);
        const docData = JSON.parse(result.toString());

        const isValid = cid.trim() === docData.cid;
        const verifiedAt = new Date().toISOString();

        // Update verification status in blockchain
        if (isValid) {
            try {
                const updateTx = contract.createTransaction('updateVerification');
                await updateTx.submit(
                    docId,
                    'verified',
                    verifiedBy || 'System',
                    verifiedAt
                );
            } catch (updateErr) {
                console.warn("⚠️ Could not update verification status:", updateErr.message);
                // Continue even if update fails (chaincode might not have this function)
            }
        }

        res.json({
            valid: isValid,
            storedCid: docData.cid,
            enteredCid: cid,
            owner: docData.owner,
            timestamp: docData.timestamp,
            verificationStatus: isValid ? 'verified' : 'pending',
            verifiedBy: isValid ? (verifiedBy || 'System') : null,
            verifiedAt: isValid ? verifiedAt : null
        });

    } catch (err) {
        console.error("🔥 VERIFY ERROR:", err);
        res.status(500).json({ error: "Verification failed" });
    } finally {
        if (gateway) gateway.disconnect();
    }
});


/* ===========================
   GET ALL DOCUMENTS
=========================== */

app.get('/documents', async (req, res) => {
    let gateway;

    try {
        const resultObj = await getContract();
        const contract = resultObj.contract;
        gateway = resultObj.gateway;

        const result = await contract.evaluateTransaction('getAllDocuments');
        const docs = JSON.parse(result.toString());

        // Ensure all documents have verification fields (for backward compatibility)
        const enrichedDocs = docs.map(doc => ({
            ...doc,
            verificationStatus: doc.verificationStatus || 'pending',
            verifiedBy: doc.verifiedBy || null,
            verifiedAt: doc.verifiedAt || null,
            txId: doc.txId || 'N/A' // Some older docs might not have txId
        }));

        res.json(enrichedDocs);

    } catch (err) {
        console.error("🔥 FETCH ALL ERROR:", err);
        res.status(500).json({ error: err.message });
    } finally {
        if (gateway) gateway.disconnect();
    }
});


/* ===========================
   GET VERIFICATION HISTORY (Optional)
=========================== */

app.get('/verification-history/:docId', async (req, res) => {
    let gateway;

    try {
        const resultObj = await getContract();
        const contract = resultObj.contract;
        gateway = resultObj.gateway;

        // Try to get verification history if chaincode supports it
        const result = await contract.evaluateTransaction(
            'getVerificationHistory',
            req.params.docId
        );

        res.json(JSON.parse(result.toString()));

    } catch (err) {
        console.error("🔥 VERIFICATION HISTORY ERROR:", err);
        res.status(404).json({ 
            error: "Verification history not available",
            message: err.message 
        });
    } finally {
        if (gateway) gateway.disconnect();
    }
});


/* ===========================
   SERVER
=========================== */

app.listen(3000, () => {
    console.log("✅ Backend running on http://localhost:3000");
    console.log("📝 Endpoints:");
    console.log("   POST /upload");
    console.log("   GET  /fetch/:docId");
    console.log("   POST /verify");
    console.log("   GET  /documents");
    console.log("   GET  /verification-history/:docId");
});
