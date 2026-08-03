import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import "./App.css";

// Format date helper
const formatDate = (timestamp) => {
  if (!timestamp) return "N/A";
  const date = new Date(timestamp);
  return date.toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// Truncate helper with copy
const truncate = (str, length = 12) => {
  if (!str) return "";
  return str.length > length ? `${str.substring(0, length)}...` : str;
};

function App() {
  const [activeTab, setActiveTab] = useState("upload");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [copiedField, setCopiedField] = useState("");

  // States
  const [file, setFile] = useState(null);
  const [uploadId, setUploadId] = useState("");
  const [owner, setOwner] = useState("");
  const [uploadResult, setUploadResult] = useState(null);
  
  const [fetchId, setFetchId] = useState("");
  const [fetchResult, setFetchResult] = useState(null);
  
  const [verifyId, setVerifyId] = useState("");
  const [verifyCid, setVerifyCid] = useState("");
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifierName, setVerifierName] = useState("");
  
  const [documents, setDocuments] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [stats, setStats] = useState(null);

  const API_BASE = "http://localhost:3000";

  /* ================= UTILITY FUNCTIONS ================= */
  const showSuccess = (message) => {
    setSuccessMessage(message);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const showError = (message) => {
    setError(message);
    setTimeout(() => setError(""), 5000);
  };

  const handleCopy = (text, fieldName) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(""), 2000);
  };

  /* ================= API HANDLERS ================= */
  const handleAction = async (actionFn) => {
    try {
      setLoading(true);
      setError("");
      await actionFn();
    } catch (err) {
      showError(err.response?.data?.error || err.message || "Operation failed");
    } finally {
      setLoading(false);
    }
  };

  const uploadFile = () => handleAction(async () => {
    if (!file || !uploadId || !owner) {
      throw new Error("Please fill all fields");
    }
    
    const formData = new FormData();
    formData.append("document", file);
    formData.append("docId", uploadId);
    formData.append("owner", owner);
    
    const res = await axios.post(`${API_BASE}/upload`, formData);
    setUploadResult(res.data);
    showSuccess("Document uploaded successfully!");
    
    // Reset form
    setFile(null);
    setUploadId("");
    setOwner("");
    document.getElementById("fileInput").value = "";
  });

  const fetchDocument = () => handleAction(async () => {
    if (!fetchId) throw new Error("Please enter Document ID");
    
    const res = await axios.get(`${API_BASE}/fetch/${fetchId}`);
    setFetchResult(res.data);
  });

  const verifyDocument = () => handleAction(async () => {
    if (!verifyId || !verifyCid) {
      throw new Error("Please enter both Document ID and CID");
    }
    
    const res = await axios.post(`${API_BASE}/verify`, { 
      docId: verifyId, 
      cid: verifyCid,
      verifiedBy: verifierName || "System"
    });
    
    setVerifyResult(res.data);
    
    if (res.data.valid) {
      showSuccess("Document verified successfully!");
      await fetchAllDocuments();   // Always refresh
    }
  });

  const fetchAllDocuments = useCallback(() => handleAction(async () => {
    const res = await axios.get(`${API_BASE}/documents`);
    setDocuments(res.data);
  }), []);

  const fetchStats = useCallback(() => handleAction(async () => {
    const res = await axios.get(`${API_BASE}/stats`);
    setStats(res.data);
  }), []);

  useEffect(() => {
    if (activeTab === "documents") {
      fetchAllDocuments();
      fetchStats();
    }
  }, [activeTab, fetchAllDocuments, fetchStats]);

  // Filter documents
  const filteredDocuments = documents.filter(doc => {
    const matchesSearch = doc.docId.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         doc.owner.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterStatus === "all" || doc.verificationStatus === filterStatus;
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="container">
      <div className="grain-overlay"></div>
      <div className="blob blob-1"></div>
      <div className="blob blob-2"></div>
      
      <div className="app-card">
        <header className="header">
          <div className="logo-container">
            <div className="logo-shield">
              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2L3 7V11C3 16.55 6.84 21.74 12 23C17.16 21.74 21 16.55 21 11V7L12 2Z" 
                      fill="currentColor" opacity="0.2"/>
                <path d="M12 2L3 7V11C3 16.55 6.84 21.74 12 23C17.16 21.74 21 16.55 21 11V7L12 2Z" 
                      stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M9 12L11 14L15 10" stroke="currentColor" strokeWidth="2" 
                      strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <div>
              <h1>DigiLocker <span className="version-badge">v2.0</span></h1>
              <p className="subtitle">Blockchain Document Security</p>
            </div>
          </div>
        </header>

        <nav className="tabs">
          {[
            { id: "upload", label: "Upload", icon: "↑" },
            { id: "fetch", label: "Fetch", icon: "→" },
            { id: "verify", label: "Verify", icon: "✓" },
            { id: "documents", label: "Documents", icon: "◫" }
          ].map((tab) => (
            <button 
              key={tab.id} 
              className={`tab-btn ${activeTab === tab.id ? "active" : ""}`} 
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="tab-icon">{tab.icon}</span>
              <span className="tab-label">{tab.label}</span>
            </button>
          ))}
        </nav>

        <main className="main-content">
          {/* UPLOAD TAB */}
          {activeTab === "upload" && (
            <div className="form-container fade-in">
              <h2 className="section-title">Upload Document</h2>
              <p className="section-desc">Securely store your document on the blockchain with IPFS</p>
              
              <div className="form-group">
                <label>Document ID</label>
                <input 
                  type="text" 
                  placeholder="e.g., DOC-2024-001" 
                  value={uploadId}
                  onChange={e => setUploadId(e.target.value)} 
                  className="input-field"
                />
              </div>

              <div className="form-group">
                <label>Owner Name</label>
                <input 
                  type="text" 
                  placeholder="Enter document owner" 
                  value={owner}
                  onChange={e => setOwner(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="form-group">
                <label>Select File</label>
                <div className="file-upload-wrapper">
                  <input 
                    type="file" 
                    id="fileInput" 
                    onChange={e => setFile(e.target.files[0])}
                    className="file-input"
                  />
                  <label htmlFor="fileInput" className="file-label">
                    <span className="file-icon">📄</span>
                    <span className="file-text">
                      {file ? file.name : "Choose a file"}
                    </span>
                  </label>
                </div>
              </div>

              <button 
                className="primary-btn" 
                onClick={uploadFile} 
                disabled={loading || !file || !uploadId || !owner}
              >
                {loading ? (
                  <><span className="spinner"></span> Uploading...</>
                ) : (
                  <><span>🔐</span> Upload to Blockchain</>
                )}
              </button>

              {uploadResult && (
                <div className="result-card success-card slide-up">
                  <h3>✓ Upload Successful</h3>
                  <div className="result-item">
                    <span className="result-label">CID:</span>
                    <span className="result-value" onClick={() => handleCopy(uploadResult.cid, 'cid')}>
                      {truncate(uploadResult.cid, 40)}
                      <button className="copy-btn">
                        {copiedField === 'cid' ? '✓' : '📋'}
                      </button>
                    </span>
                  </div>
                  <div className="result-item">
                    <span className="result-label">Transaction ID:</span>
                    <span className="result-value" onClick={() => handleCopy(uploadResult.txId, 'txId')}>
                      {truncate(uploadResult.txId, 30)}
                      <button className="copy-btn">
                        {copiedField === 'txId' ? '✓' : '📋'}
                      </button>
                    </span>
                  </div>
                  <div className="result-item">
                    <span className="result-label">Timestamp:</span>
                    <span className="result-value">{formatDate(uploadResult.timestamp)}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* FETCH TAB */}
          {activeTab === "fetch" && (
            <div className="form-container fade-in">
              <h2 className="section-title">Fetch Document</h2>
              <p className="section-desc">Retrieve document details from the blockchain</p>
              
              <div className="form-group">
                <label>Document ID</label>
                <input 
                  type="text" 
                  placeholder="Enter document ID to fetch" 
                  value={fetchId}
                  onChange={e => setFetchId(e.target.value)}
                  className="input-field"
                  onKeyPress={e => e.key === 'Enter' && fetchDocument()}
                />
              </div>

              <button 
                className="primary-btn" 
                onClick={fetchDocument}
                disabled={loading || !fetchId}
              >
                {loading ? (
                  <><span className="spinner"></span> Fetching...</>
                ) : (
                  <><span>🔍</span> Fetch Document</>
                )}
              </button>

              {fetchResult && (
                <div className="result-card info-card slide-up">
                  <h3>Document Details</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <span className="detail-label">Document ID</span>
                      <span className="detail-value">{fetchResult.docId}</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Owner</span>
                      <span className="detail-value">{fetchResult.owner}</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Upload Date</span>
                      <span className="detail-value">{formatDate(fetchResult.timestamp)}</span>
                    </div>
                    <div className="detail-item full-width">
                      <span className="detail-label">CID</span>
                      <span className="detail-value monospace" onClick={() => handleCopy(fetchResult.cid, 'fetchCid')}>
                        {fetchResult.cid}
                        <button className="copy-btn-inline">
                          {copiedField === 'fetchCid' ? '✓' : '📋'}
                        </button>
                      </span>
                    </div>
                    <div className="detail-item full-width">
                      <span className="detail-label">Hash</span>
                      <span className="detail-value monospace">{truncate(fetchResult.hash, 50)}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VERIFY TAB */}
          {activeTab === "verify" && (
            <div className="form-container fade-in">
              <h2 className="section-title">Verify Document</h2>
              <p className="section-desc">Confirm document integrity by comparing CID</p>
              
              <div className="form-group">
                <label>Document ID</label>
                <input 
                  type="text" 
                  placeholder="Enter document ID" 
                  value={verifyId}
                  onChange={e => setVerifyId(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="form-group">
                <label>IPFS CID</label>
                <input 
                  type="text" 
                  placeholder="Enter CID to verify" 
                  value={verifyCid}
                  onChange={e => setVerifyCid(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="form-group">
                <label>Verified By</label>
                <input 
                  type="text" 
                  placeholder="Your name or identifier" 
                  value={verifierName}
                  onChange={e => setVerifierName(e.target.value)}
                  className="input-field"
                />
              </div>

              <button 
                className="primary-btn" 
                onClick={verifyDocument}
                disabled={loading || !verifyId || !verifyCid}
              >
                {loading ? (
                  <><span className="spinner"></span> Verifying...</>
                ) : (
                  <><span>🔐</span> Verify Integrity</>
                )}
              </button>

              {verifyResult && (
                <div className={`result-card ${verifyResult.valid ? 'success-card' : 'error-card'} slide-up`}>
                  <h3>
                    {verifyResult.valid ? '✓ Verification Successful' : '✗ Verification Failed'}
                  </h3>
                  <div className="verification-status">
                    <div className={`status-badge ${verifyResult.valid ? 'verified' : 'failed'}`}>
                      {verifyResult.valid ? 'INTEGRITY CONFIRMED' : 'HASH MISMATCH'}
                    </div>
                  </div>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <span className="detail-label">Owner</span>
                      <span className="detail-value">{verifyResult.owner}</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Upload Date</span>
                      <span className="detail-value">{formatDate(verifyResult.timestamp)}</span>
                    </div>
                    {verifyResult.valid && (
                      <>
                        <div className="detail-item">
                          <span className="detail-label">Verified By</span>
                          <span className="detail-value">{verifyResult.verifiedBy}</span>
                        </div>
                        <div className="detail-item">
                          <span className="detail-label">Verification Date</span>
                          <span className="detail-value">{formatDate(verifyResult.verificationDate)}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* DOCUMENTS TAB */}
          {activeTab === "documents" && (
            <div className="documents-container fade-in">
              <div className="documents-header">
                <h2 className="section-title">All Documents</h2>
                
                {stats && (
                  <div className="stats-grid">
                    <div className="stat-card">
                      <div className="stat-value">{stats.totalDocuments}</div>
                      <div className="stat-label">Total</div>
                    </div>
                    <div className="stat-card verified">
                      <div className="stat-value">{stats.verifiedDocuments}</div>
                      <div className="stat-label">Verified</div>
                    </div>
                    <div className="stat-card pending">
                      <div className="stat-value">{stats.pendingDocuments}</div>
                      <div className="stat-label">Pending</div>
                    </div>
                    <div className="stat-card recent">
                      <div className="stat-value">{stats.recentUploads}</div>
                      <div className="stat-label">Recent (24h)</div>
                    </div>
                  </div>
                )}

                <div className="controls-row">
                  <div className="search-box">
                    <span className="search-icon">🔍</span>
                    <input
                      type="text"
                      placeholder="Search by ID or owner..."
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      className="search-input"
                    />
                  </div>
                  
                  <div className="filter-group">
                    <button
                      className={`filter-btn ${filterStatus === 'all' ? 'active' : ''}`}
                      onClick={() => setFilterStatus('all')}
                    >
                      All
                    </button>
                    <button
                      className={`filter-btn ${filterStatus === 'verified' ? 'active' : ''}`}
                      onClick={() => setFilterStatus('verified')}
                    >
                      Verified
                    </button>
                    <button
                      className={`filter-btn ${filterStatus === 'pending' ? 'active' : ''}`}
                      onClick={() => setFilterStatus('pending')}
                    >
                      Pending
                    </button>
                  </div>
                </div>
              </div>

              <div className="documents-grid">
                {filteredDocuments.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon">📭</div>
                    <p>No documents found</p>
                  </div>
                ) : (
                  filteredDocuments.map((doc, index) => (
                    <div key={index} className="document-card" style={{ animationDelay: `${index * 0.05}s` }}>
                      <div className="card-header">
                        <div className="doc-id-badge">{doc.docId}</div>
                        <div className={`status-indicator ${doc.verificationStatus}`}>
                          {doc.verificationStatus === 'verified' ? '✓' : '⏱'}
                        </div>
                      </div>

                      <div className="card-body">
                        <div className="info-row">
                          <span className="info-label">Owner</span>
                          <span className="info-value">{doc.owner}</span>
                        </div>

                        <div className="info-row">
                          <span className="info-label">Upload Date</span>
                          <span className="info-value">{formatDate(doc.timestamp)}</span>
                        </div>

                        <div className="info-row">
                          <span className="info-label">CID</span>
                          <span 
                            className="info-value clickable monospace" 
                            onClick={() => handleCopy(doc.cid, `cid-${index}`)}
                            title="Click to copy"
                          >
                            {truncate(doc.cid, 20)}
                            <span className="copy-indicator">
                              {copiedField === `cid-${index}` ? '✓' : '📋'}
                            </span>
                          </span>
                        </div>

                        {doc.txId && (
                          <div className="info-row">
                            <span className="info-label">Transaction ID</span>
                            <span 
                              className="info-value clickable monospace" 
                              onClick={() => handleCopy(doc.txId, `tx-${index}`)}
                              title="Click to copy"
                            >
                              {truncate(doc.txId, 20)}
                              <span className="copy-indicator">
                                {copiedField === `tx-${index}` ? '✓' : '📋'}
                              </span>
                            </span>
                          </div>
                        )}

                        <div className="verification-section">
                          <div className={`verification-badge ${doc.verificationStatus}`}>
                            {doc.verificationStatus === 'verified' ? (
                              <>
                                <span className="badge-icon">✓</span>
                                <span>Verified</span>
                              </>
                            ) : (
                              <>
                                <span className="badge-icon">⏱</span>
                                <span>Pending Verification</span>
                              </>
                            )}
                          </div>

                          {doc.verificationStatus === 'verified' && (
                            <div className="verification-details">
                              <div className="verify-info">
                                <span className="verify-label">Verified by:</span>
                                <span className="verify-value">{doc.verifiedBy || 'N/A'}</span>
                              </div>
                              <div className="verify-info">
                                <span className="verify-label">Date:</span>
                                <span className="verify-value">{formatDate(doc.verifiedAt)}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </main>

        {/* Toast Notifications */}
        {error && (
          <div className="toast toast-error slide-in">
            <span className="toast-icon">⚠</span>
            {error}
          </div>
        )}
        
        {successMessage && (
          <div className="toast toast-success slide-in">
            <span className="toast-icon">✓</span>
            {successMessage}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
