
import React, { useState, useEffect } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import { IRISSounds } from '../utils/audio';
import { HARDWIRED_FACES, MASTER_PASSCODE } from '../utils/faces';

interface FaceAuthenticatorProps {
  isCameraActive: boolean;
  captureFrame: () => string | null;
  onAuthenticated: () => void;
  onError: (msg: string) => void;
}

const FaceAuthenticator: React.FC<FaceAuthenticatorProps> = ({ 
  isCameraActive, 
  captureFrame, 
  onAuthenticated, 
  onError 
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusText, setStatusText] = useState("SECURE TERMINAL LOCKED");
  const [passcodeInput, setPasscodeInput] = useState('');

  useEffect(() => {
    console.log("[IRIS-AUTH] FaceAuthenticator module mounted.");
  }, []);

  // Helper to ensure we send raw Base64 to Gemini, even if user pasted a Data URI
  const cleanBase64 = (str: string) => {
    if (str.includes('base64,')) {
      return str.split('base64,')[1];
    }
    return str;
  };

  const handlePasscodeSubmit = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
        if (passcodeInput === MASTER_PASSCODE) {
            console.log("[IRIS-AUTH] Master passcode accepted.");
            IRISSounds.play('click');
            setStatusText("ACCESS GRANTED");
            setTimeout(onAuthenticated, 800);
        } else {
             console.warn("[IRIS-AUTH] Invalid passcode attempt.");
             IRISSounds.play('error');
             setPasscodeInput('');
             setStatusText("INVALID ACCESS CODE");
        }
    }
  };

  const handleScan = async () => {
    console.log("[IRIS-AUTH] Unlock initiation sequence started.");
    if (isProcessing) return;
    
    // 1. Gather Reference Faces (LocalStorage + Hardwired)
    const storedFacesJSON = localStorage.getItem('iris_known_faces');
    const storedFaceLegacy = localStorage.getItem('iris_face_id'); // Backward compatibility
    
    let localFaces: string[] = storedFacesJSON ? JSON.parse(storedFacesJSON) : [];
    if (storedFaceLegacy && !localFaces.includes(storedFaceLegacy)) {
        localFaces.push(storedFaceLegacy);
    }

    const referenceFaces = [...HARDWIRED_FACES, ...localFaces];
    console.log(`[IRIS-AUTH] Loaded ${referenceFaces.length} reference faces.`);

    if (referenceFaces.length === 0) {
        console.warn("[IRIS-AUTH] No enrolled faces found (Local or Hardwired).");
        IRISSounds.play('error');
        setStatusText("NO ENROLLED USER DETECTED");
        return;
    }

    // 2. Validate Camera Input
    const currentFace = captureFrame();
    if (!currentFace) {
        console.warn("[IRIS-AUTH] Failed to capture frame. Video stream may not be ready.");
        IRISSounds.play('error');
        setStatusText("CAMERA READ ERROR - CHECK OPTICS");
        return;
    }
    console.log("[IRIS-AUTH] Frame captured successfully.");

    // 3. Validate System Core
    if (!process.env.API_KEY) {
        console.error("[IRIS-AUTH] Missing API Key.");
        IRISSounds.play('error');
        setStatusText("SYSTEM ERROR: MISSING API KEY");
        return;
    }

    setIsProcessing(true);
    setStatusText("ANALYZING BIOMETRIC DATA...");
    IRISSounds.play('boot');

    try {
        // 4. Initialize Gemini Vision
        console.log("[IRIS-AUTH] Initializing Gemini Vision for biometric analysis...");
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
        
        // 5. Construct Payload (Many-to-One Comparison)
        const parts: any[] = [];
        
        // Add all reference faces (cleaned)
        referenceFaces.forEach(faceData => {
            parts.push({ inlineData: { mimeType: 'image/jpeg', data: cleanBase64(faceData) } });
        });

        // Add the probe face (current capture)
        parts.push({ inlineData: { mimeType: 'image/jpeg', data: currentFace } });

        // Add instruction
        parts.push({ 
            text: `I have provided ${referenceFaces.length} reference image(s) followed by 1 probe image (the last one). 
                   Task: Determine if the person in the PROBE image (the last one) matches the identity of ANY of the people in the REFERENCE images (the preceding ones).
                   Ignore differences in lighting, background, or age. Focus on facial features.` 
        });

        // 6. Call API
        console.log("[IRIS-AUTH] Sending request to Gemini...");
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview', 
            contents: { parts },
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    match: { type: Type.BOOLEAN },
                    confidence: { type: Type.NUMBER, description: "Confidence score between 0 and 1" }
                  },
                  required: ['match', 'confidence']
                }
            }
        });

        // 7. Validate Result
        const result = JSON.parse(response.text || '{}');
        console.log("[IRIS-AUTH] Auth Result received:", result);
        
        if (result.match && result.confidence > 0.75) {
            console.log("[IRIS-AUTH] Identity Verified.");
            IRISSounds.play('click');
            setStatusText("IDENTITY VERIFIED");
            setTimeout(onAuthenticated, 800);
        } else {
            console.warn("[IRIS-AUTH] Identity Mismatch.");
            IRISSounds.play('error');
            setStatusText("ACCESS DENIED");
            onError("Biometric mismatch.");
            setIsProcessing(false);
        }
    } catch (e) {
        console.error("[IRIS-AUTH] Auth failed", e);
        IRISSounds.play('error');
        setStatusText("NEURAL LINK FAILURE");
        setIsProcessing(false);
    }
  };

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center z-[100] pointer-events-auto gap-8">
      {/* Bio Scanner */}
      <div className="w-64 h-64 md:w-80 md:h-80 border-2 border-rose-500/50 rounded-full flex flex-col items-center justify-center relative bg-black/40 backdrop-blur-sm shadow-[0_0_50px_rgba(244,63,94,0.2)]">
          {/* Animated Rings */}
          <div className="absolute inset-0 border border-rose-500/20 rounded-full animate-[spin_4s_linear_infinite]"></div>
          <div className="absolute inset-4 border border-rose-500/20 rounded-full animate-[spin_3s_linear_infinite_reverse]"></div>
          
          <div className="text-rose-500 font-orbitron text-xs tracking-[0.3em] uppercase mb-4 animate-pulse">Retinal Scan</div>
          
          <button 
            onClick={handleScan}
            disabled={isProcessing || !isCameraActive}
            className="px-6 py-2 bg-rose-500/10 border border-rose-500 text-rose-500 rounded font-mono text-[10px] tracking-widest uppercase hover:bg-rose-500/20 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer z-50"
          >
            {isProcessing ? 'SCANNING...' : 'INITIATE UNLOCK'}
          </button>
          
          <div className="text-[8px] text-rose-400 mt-2 font-mono uppercase tracking-wider text-center px-4 min-h-[12px]">
            {!isCameraActive ? "WAITING FOR OPTICS..." : (isProcessing ? statusText : (statusText === "SECURE TERMINAL LOCKED" ? "READY FOR AUTHENTICATION" : statusText))}
          </div>
      </div>

      {/* Manual Override */}
      <div className="w-48">
          <input 
            type="password"
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            onKeyDown={handlePasscodeSubmit}
            placeholder="ENTER PASSCODE"
            className="w-full bg-black/60 border-b border-rose-500/50 text-center text-rose-500 font-mono tracking-[0.2em] py-2 focus:outline-none focus:border-rose-500 placeholder-rose-900/50 text-xs"
          />
      </div>
    </div>
  );
};

export default FaceAuthenticator;
