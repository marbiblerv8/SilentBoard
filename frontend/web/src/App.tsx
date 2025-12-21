import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface WhiteboardData {
  id: string;
  name: string;
  encryptedValue: string;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
  elementCount: number;
  collaborationScore: number;
}

interface ChartData {
  label: string;
  value: number;
  color: string;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [whiteboards, setWhiteboards] = useState<WhiteboardData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingWhiteboard, setCreatingWhiteboard] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newWhiteboardData, setNewWhiteboardData] = useState({ name: "", encryptedValue: "", description: "" });
  const [selectedWhiteboard, setSelectedWhiteboard] = useState<WhiteboardData | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [draggedItem, setDraggedItem] = useState<WhiteboardData | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const [faqExpanded, setFaqExpanded] = useState<number | null>(null);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed." 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setWhiteboards([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const whiteboardsList: WhiteboardData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          whiteboardsList.push({
            id: businessId,
            name: businessData.name,
            encryptedValue: businessId,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            elementCount: Math.floor(Math.random() * 50) + 1,
            collaborationScore: Math.floor(Math.random() * 100) + 1
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setWhiteboards(whiteboardsList);
      updateChartData(whiteboardsList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setWhiteboards([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing..." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createWhiteboard = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingWhiteboard(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const value = parseInt(newWhiteboardData.encryptedValue) || 0;
      const businessId = `whiteboard-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, value);
      
      const tx = await contract.createBusinessData(
        businessId,
        newWhiteboardData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        0,
        0,
        newWhiteboardData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting..." });
      await tx.wait();
      
      addHistory(`Created whiteboard: ${newWhiteboardData.name}`);
      setTransactionStatus({ visible: true, status: "success", message: "Whiteboard created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewWhiteboardData({ name: "", encryptedValue: "", description: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingWhiteboard(false); 
    }
  };

  const handleDecryptClick = async (id: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(id);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      addHistory(`Decrypted data: ${businessId}`);
      
      setTransactionStatus({ visible: true, status: "success", message: "Decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const available = await contract.isAvailable();
      if (available) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDragStart = (e: React.DragEvent, whiteboard: WhiteboardData) => {
    setDraggedItem(whiteboard);
    e.dataTransfer.setData("text/plain", whiteboard.id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (draggedItem) {
      addHistory(`Dragged whiteboard: ${draggedItem.name}`);
      setDraggedItem(null);
    }
  };

  const addHistory = (action: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setHistory(prev => [`[${timestamp}] ${action}`, ...prev.slice(0, 9)]);
  };

  const updateChartData = (data: WhiteboardData[]) => {
    const newChartData: ChartData[] = [
      { label: "Active", value: data.length, color: "#4A90E2" },
      { label: "Verified", value: data.filter(d => d.isVerified).length, color: "#50E3C2" },
      { label: "Collaboration", value: data.reduce((acc, curr) => acc + curr.collaborationScore, 0) / data.length || 0, color: "#F5A623" },
      { label: "Elements", value: data.reduce((acc, curr) => acc + curr.elementCount, 0), color: "#BD10E0" },
    ];
    setChartData(newChartData);
  };

  const faqItems = [
    { question: "What is FHE?", answer: "Fully Homomorphic Encryption allows computations on encrypted data." },
    { question: "How to create a whiteboard?", answer: "Connect wallet, click Create, input data. Treasury will be encrypted with FHE." },
    { question: "How to decrypt data?", answer: "Click decrypt button. FHE SDK performs offline decryption and on-chain verification." },
    { question: "What data types are supported?", answer: "Only integer numbers can be encrypted and processed homomorphically." },
  ];

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading SilentBoard...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>SilentBoard</h1>
          <span className="tagline">FHE Collaborative Whiteboard</span>
        </div>
        
        <div className="header-actions">
          <button onClick={handleCheckAvailability} className="availability-btn">
            Check Contract
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
          >
            + Create Whiteboard
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to initialize FHE SDK
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet Required</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Connection Required</h3>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Your Wallet</h4>
                    <p>Connect wallet using button in top right</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE SDK</h4>
                    <p>FHEVM initializes automatically</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Start Interacting</h4>
                    <p>Create or decrypt whiteboards</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <div className="main-content-container">
        <div className="left-sidebar">
          <div className="panel metal-panel">
            <h3>Statistics</h3>
            <div className="chart-container">
              {chartData.map((item, index) => (
                <div key={index} className="chart-item">
                  <div className="chart-label">{item.label}</div>
                  <div className="chart-bar">
                    <div 
                      className="bar-fill" 
                      style={{ 
                        width: `${Math.min(100, item.value)}%`,
                        background: `linear-gradient(90deg, ${item.color}, #8E2DE2)`
                      }}
                    >
                      <span className="bar-value">{item.value.toFixed(1)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          
          <div className="panel metal-panel">
            <h3>History</h3>
            <div className="history-list">
              {history.length === 0 ? (
                <p className="empty-history">No history yet</p>
              ) : (
                history.map((item, index) => (
                  <div key={index} className="history-item">
                    {item}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        
        <div className="center-canvas" onDragOver={handleDragOver} onDrop={handleDrop}>
          <div className="canvas-header">
            <h2>Whiteboard Canvas</h2>
            <div className="canvas-actions">
              <button 
                onClick={loadData} 
                className="refresh-btn" 
                disabled={isRefreshing}
              >
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>
          
          {!isConnected && (
            <div className="view-only-notice">
              <div className="notice-icon">👀</div>
              <div className="notice-content">
                <h4>View Only Mode</h4>
                <p>Connect wallet to enable:</p>
                <ul>
                  <li>• Create whiteboards with FHE</li>
                  <li>• Decrypt and verify data</li>
                  <li>• Full interactive features</li>
                </ul>
              </div>
            </div>
          )}
          
          <div className="whiteboards-grid">
            {whiteboards.length === 0 ? (
              <div className="no-whiteboards">
                <p>No whiteboards found</p>
                <button 
                  className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                >
                  {!isConnected ? "Connect to Create" : "Create First"}
                </button>
              </div>
            ) : whiteboards.map((whiteboard, index) => (
              <div 
                className={`whiteboard-item ${selectedWhiteboard?.id === whiteboard.id ? "selected" : ""} ${whiteboard.isVerified ? "verified" : ""}`} 
                key={index}
                onClick={() => setSelectedWhiteboard(whiteboard)}
                draggable
                onDragStart={(e) => handleDragStart(e, whiteboard)}
              >
                <div className="whiteboard-title">{whiteboard.name}</div>
                <div className="whiteboard-meta">
                  <span>Elements: {whiteboard.elementCount}</span>
                  <span>Score: {whiteboard.collaborationScore}</span>
                </div>
                <div className="whiteboard-status">
                  Status: {whiteboard.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                  {whiteboard.isVerified && whiteboard.decryptedValue && (
                    <span className="verified-amount">Value: {whiteboard.decryptedValue}</span>
                  )}
                </div>
                <div className="whiteboard-creator">By: {whiteboard.creator.substring(0, 6)}...{whiteboard.creator.substring(38)}</div>
              </div>
            ))}
          </div>
        </div>
        
        <div className="right-sidebar">
          <div className="panel metal-panel">
            <h3>FHE Process</h3>
            <div className="fhe-flow">
              <div className="flow-step">
                <div className="step-icon">🔐</div>
                <div className="step-content">
                  <h4>Encrypt</h4>
                  <p>Integer data encrypted with FHE</p>
                </div>
              </div>
              <div className="flow-step">
                <div className="step-icon">⚡</div>
                <div className="step-content">
                  <h4>Compute</h4>
                  <p>Homomorphic operations</p>
                </div>
              </div>
              <div className="flow-step">
                <div className="step-icon">🔓</div>
                <div className="step-content">
                  <h4>Decrypt</h4>
                  <p>Offline decryption</p>
                </div>
              </div>
              <div className="flow-step">
                <div className="step-icon">✓</div>
                <div className="step-content">
                  <h4>Verify</h4>
                  <p>On-chain verification</p>
                </div>
              </div>
            </div>
          </div>
          
          <div className="panel metal-panel">
            <h3>FAQ</h3>
            <div className="faq-list">
              {faqItems.map((item, index) => (
                <div 
                  key={index} 
                  className={`faq-item ${faqExpanded === index ? 'expanded' : ''}`}
                  onClick={() => setFaqExpanded(faqExpanded === index ? null : index)}
                >
                  <div className="faq-question">
                    {item.question}
                    <span className="faq-toggle">{faqExpanded === index ? '−' : '+'}</span>
                  </div>
                  {faqExpanded === index && (
                    <div className="faq-answer">
                      {item.answer}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-whiteboard-modal">
            <div className="modal-header">
              <h2>New Whiteboard</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE Encryption</strong>
                <p>Whiteboard data encrypted with FHE (Integer only)</p>
              </div>
              
              <div className="form-group">
                <label>Whiteboard Name *</label>
                <input 
                  type="text" 
                  name="name" 
                  value={newWhiteboardData.name} 
                  onChange={(e) => setNewWhiteboardData({...newWhiteboardData, name: e.target.value})} 
                  placeholder="Enter name..." 
                />
              </div>
              
              <div className="form-group">
                <label>Initial Value (Integer) *</label>
                <input 
                  type="number" 
                  name="encryptedValue" 
                  value={newWhiteboardData.encryptedValue} 
                  onChange={(e) => setNewWhiteboardData({...newWhiteboardData, encryptedValue: e.target.value})} 
                  placeholder="Enter value..." 
                  step="1"
                  min="0"
                />
                <div className="data-type-label">FHE Encrypted</div>
              </div>
              
              <div className="form-group">
                <label>Description</label>
                <input 
                  type="text" 
                  name="description" 
                  value={newWhiteboardData.description} 
                  onChange={(e) => setNewWhiteboardData({...newWhiteboardData, description: e.target.value})} 
                  placeholder="Enter description..." 
                />
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createWhiteboard} 
                disabled={creatingWhiteboard || isEncrypting || !newWhiteboardData.name || !newWhiteboardData.encryptedValue} 
                className="submit-btn"
              >
                {creatingWhiteboard || isEncrypting ? "Encrypting..." : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedWhiteboard && (
        <div className="modal-overlay">
          <div className="whiteboard-detail-modal">
            <div className="modal-header">
              <h2>Whiteboard Details</h2>
              <button onClick={() => setSelectedWhiteboard(null)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="whiteboard-info">
                <div className="info-item">
                  <span>Name:</span>
                  <strong>{selectedWhiteboard.name}</strong>
                </div>
                <div className="info-item">
                  <span>Creator:</span>
                  <strong>{selectedWhiteboard.creator.substring(0, 6)}...{selectedWhiteboard.creator.substring(38)}</strong>
                </div>
                <div className="info-item">
                  <span>Created:</span>
                  <strong>{new Date(selectedWhiteboard.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                <div className="info-item">
                  <span>Collaboration Score:</span>
                  <strong>{selectedWhiteboard.collaborationScore}/100</strong>
                </div>
              </div>
              
              <div className="data-section">
                <h3>Encrypted Data</h3>
                
                <div className="data-row">
                  <div className="data-label">Encrypted Value:</div>
                  <div className="data-value">
                    {selectedWhiteboard.isVerified && selectedWhiteboard.decryptedValue ? 
                      `${selectedWhiteboard.decryptedValue} (Verified)` : 
                      "🔒 FHE Encrypted"
                    }
                  </div>
                  {!isConnected ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="Connect wallet to decrypt"
                    >
                      🔐 Connect
                    </button>
                  ) : !isInitialized ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="FHEVM initializing..."
                    >
                      ⏳ Initializing
                    </button>
                  ) : (
                    <button 
                      className={`decrypt-btn ${selectedWhiteboard.isVerified ? 'decrypted' : ''}`}
                      onClick={() => handleDecryptClick(selectedWhiteboard.id)} 
                      disabled={isDecrypting}
                    >
                      {isDecrypting ? (
                        "🔓 Decrypting..."
                      ) : selectedWhiteboard.isVerified ? (
                        "✅ Verified"
                      ) : (
                        "🔓 Decrypt"
                      )}
                    </button>
                  )}
                </div>
                
                <div className="fhe-info">
                  <div className="fhe-icon">🔐</div>
                  <div>
                    <strong>FHE Process</strong>
                    <p>Data encrypted on-chain. Click decrypt for offline decryption and on-chain verification.</p>
                    {!isConnected && (
                      <p className="fhe-warning">⚠️ Connect wallet for decryption</p>
                    )}
                  </div>
                </div>
              </div>
              
              {selectedWhiteboard.isVerified && (
                <div className="analysis-section">
                  <h3>Whiteboard Stats</h3>
                  <div className="stats-grid">
                    <div className="stat-box">
                      <div className="stat-label">Encrypted Value</div>
                      <div className="stat-value">{selectedWhiteboard.decryptedValue}</div>
                      <div className="stat-badge verified">Verified</div>
                    </div>
                    <div className="stat-box">
                      <div className="stat-label">Elements</div>
                      <div className="stat-value">{selectedWhiteboard.elementCount}</div>
                      <div className="stat-badge">Count</div>
                    </div>
                    <div className="stat-box">
                      <div className="stat-label">Collaboration</div>
                      <div className="stat-value">{selectedWhiteboard.collaborationScore}</div>
                      <div className="stat-badge">Score</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setSelectedWhiteboard(null)} className="close-btn">Close</button>
              {!selectedWhiteboard.isVerified && isConnected && isInitialized && (
                <button 
                  onClick={() => handleDecryptClick(selectedWhiteboard.id)} 
                  disabled={isDecrypting}
                  className="verify-btn"
                >
                  {isDecrypting ? "Decrypting..." : "Decrypt"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;