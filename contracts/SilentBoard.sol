pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract SilentBoard is ZamaEthereumConfig {
    
    struct WhiteboardData {
        string boardName;                    
        euint32 encryptedVectorData;        
        uint256 publicValue1;          
        uint256 publicValue2;          
        string description;            
        address creator;               
        uint256 timestamp;             
        uint32 decryptedVectorData; 
        bool isVerified; 
    }
    

    mapping(string => WhiteboardData) public whiteboardData;
    
    string[] public boardIds;
    
    event WhiteboardCreated(string indexed boardId, address indexed creator);
    event DecryptionVerified(string indexed boardId, uint32 decryptedVectorData);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createWhiteboard(
        string calldata boardId,
        string calldata boardName,
        externalEuint32 encryptedVectorData,
        bytes calldata inputProof,
        uint256 publicValue1,
        uint256 publicValue2,
        string calldata description
    ) external {
        require(bytes(whiteboardData[boardId].boardName).length == 0, "Whiteboard already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedVectorData, inputProof)), "Invalid encrypted input");
        
        whiteboardData[boardId] = WhiteboardData({
            boardName: boardName,
            encryptedVectorData: FHE.fromExternal(encryptedVectorData, inputProof),
            publicValue1: publicValue1,
            publicValue2: publicValue2,
            description: description,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedVectorData: 0,
            isVerified: false
        });
        
        FHE.allowThis(whiteboardData[boardId].encryptedVectorData);
        
        FHE.makePubliclyDecryptable(whiteboardData[boardId].encryptedVectorData);
        
        boardIds.push(boardId);
        
        emit WhiteboardCreated(boardId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata boardId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(whiteboardData[boardId].boardName).length > 0, "Whiteboard does not exist");
        require(!whiteboardData[boardId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(whiteboardData[boardId].encryptedVectorData);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        whiteboardData[boardId].decryptedVectorData = decodedValue;
        whiteboardData[boardId].isVerified = true;
        
        emit DecryptionVerified(boardId, decodedValue);
    }
    
    function getEncryptedVectorData(string calldata boardId) external view returns (euint32) {
        require(bytes(whiteboardData[boardId].boardName).length > 0, "Whiteboard does not exist");
        return whiteboardData[boardId].encryptedVectorData;
    }
    
    function getWhiteboardData(string calldata boardId) external view returns (
        string memory boardName,
        uint256 publicValue1,
        uint256 publicValue2,
        string memory description,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedVectorData
    ) {
        require(bytes(whiteboardData[boardId].boardName).length > 0, "Whiteboard does not exist");
        WhiteboardData storage data = whiteboardData[boardId];
        
        return (
            data.boardName,
            data.publicValue1,
            data.publicValue2,
            data.description,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedVectorData
        );
    }
    
    function getAllBoardIds() external view returns (string[] memory) {
        return boardIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}