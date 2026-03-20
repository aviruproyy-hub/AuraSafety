import { useState, useEffect, useRef } from 'react';
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { AlertTriangle, Activity, Camera, ShieldAlert, PhoneCall, X } from 'lucide-react';
import { DrowsinessDetector } from '@/lib/drowsiness-detection';
import { FaceMesh } from '@mediapipe/face_mesh';
import { Camera as CameraUtils } from '@mediapipe/camera_utils';

export default function Monitor() {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const requestRef = useRef(null);
    const isActiveRef = useRef(false);
    const [isActive, setIsActive] = useState(false);

    // UI states
    const [status, setStatus] = useState('STANDBY');
    const [drowsyScore, setDrowsyScore] = useState(0);
    const [blinkRate, setBlinkRate] = useState(15);
    const [ear, setEar] = useState('0.00');
    const [gForce, setGForce] = useState(1.0);
    const [speed, setSpeed] = useState(0);

    // SOS states
    const [sosActive, setSosActive] = useState(false);
    const [sosCountdown, setSosCountdown] = useState(30);
    const [calibProgress, setCalibProgress] = useState(0);
    const [lastBlinkTime, setLastBlinkTime] = useState(0);

    const detectorRef = useRef(null);
    const faceMeshRef = useRef(null);

    const startMonitoring = async () => {
        let stream;
        try {
            console.log("[Monitor] Requesting camera access...");
            stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 640, height: 480, facingMode: 'user' },
                audio: true
            });
            console.log("[Monitor] Camera access granted");
        } catch (err) {
            console.error("[Monitor] Camera/Mic access denied:", err);
            setStatus('NO CAMERA ACCESS');
            return;
        }

        if (videoRef.current) {
            videoRef.current.srcObject = stream;
            // Native play return promise
            try {
                await videoRef.current.play();
                console.log("[Monitor] Video playing");
            } catch (e) {
                console.error("[Monitor] Video play error:", e);
            }
        }

        setIsActive(true);
        isActiveRef.current = true;
        setStatus('LOADING MODELS...');

        try {
            console.log("[Monitor] Constructing FaceMesh...");
            // Use FaceMesh from imports
            const fm = new FaceMesh({
                locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
            });

            fm.setOptions({
                maxNumFaces: 1,
                refineLandmarks: true,
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5
            });

            fm.onResults(onResults);

            console.log("[Monitor] Initializing FaceMesh WASM...");
            await fm.initialize();
            faceMeshRef.current = fm;
            console.log("[Monitor] FaceMesh ready");

            // Only start detector AFTER models are ready
            console.log("[Monitor] Starting DrowsinessDetector...");
            detectorRef.current = new DrowsinessDetector({
                onStatusChange: (newStatus) => {
                    console.log("[Monitor] Status changed to:", newStatus);
                    setStatus(newStatus);
                },
                onDrowsyAlert: () => console.log('[Alert] Drowsiness Detected!'),
                onYawnBurstAlert: () => console.log('[Alert] Yawn Burst Detected!'),
                onCalibProgress: (p) => {
                    setCalibProgress(p);
                    if (p < 1.0) setStatus('CALIBRATING');
                }
            });
            detectorRef.current.start();

        } catch (err) {
            console.error("[Monitor] System initialization error:", err);
            setStatus('INIT FAILED');
            return;
        }

        // Start processing loop with an async lock
        let isProcessing = false;
        let frameCount = 0;

        const processFrame = async () => {
            if (!videoRef.current || !faceMeshRef.current || !isActiveRef.current) return;

            if (videoRef.current.readyState >= 2 && !isProcessing) {
                isProcessing = true;
                try {
                    await faceMeshRef.current.send({ image: videoRef.current });
                    frameCount++;
                    if (frameCount === 1) console.log("[Monitor] FIRST frame processed by FaceMesh");
                    if (frameCount % 100 === 0) console.log(`[Monitor] Loop alive: ${frameCount} frames processed`);
                } catch (e) {
                    console.error("[Monitor] FaceMesh send error:", e);
                } finally {
                    isProcessing = false;
                }
            } else if (isProcessing) {
                // Already processing
            } else if (videoRef.current && videoRef.current.readyState < 2) {
                if (Math.random() < 0.01) console.log("[Monitor] Video not ready (readyState < 2)");
            }

            if (isActiveRef.current) {
                requestRef.current = requestAnimationFrame(processFrame);
            }
        };

        requestRef.current = requestAnimationFrame(processFrame);
    };

    const stopMonitoring = () => {
        console.log("[Monitor] Stopping monitoring...");
        if (requestRef.current) {
            cancelAnimationFrame(requestRef.current);
            requestRef.current = null;
        }
        if (videoRef.current && videoRef.current.srcObject) {
            videoRef.current.srcObject.getTracks().forEach(t => t.stop());
            videoRef.current.srcObject = null;
        }

        if (canvasRef.current) {
            const ctx = canvasRef.current.getContext('2d');
            ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        }

        setIsActive(false);
        isActiveRef.current = false;
        setStatus('STANDBY');
    };

    const onResults = (results) => {
        if (!isActiveRef.current) return;

        if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
            if (Math.random() < 0.02) console.log("[Monitor] Face Detected! Points:", results.multiFaceLandmarks[0].length);
        } else {
            if (Math.random() < 0.05) console.log("[Monitor] onResults fired: NO FACE FOUND");
        }

        const videoWidth = videoRef.current?.videoWidth || 640;
        const videoHeight = videoRef.current?.videoHeight || 480;

        // Draw mesh
        if (canvasRef.current && videoWidth > 0) {
            canvasRef.current.width = videoWidth;
            canvasRef.current.height = videoHeight;
            const canvasCtx = canvasRef.current.getContext('2d');
            canvasCtx.save();
            canvasCtx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

            if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
                for (const landmarks of results.multiFaceLandmarks) {
                    canvasCtx.fillStyle = '#00f0ff';
                    for (const pt of landmarks) {
                        canvasCtx.beginPath();
                        // Draw at the exact same location as the video frame pixels
                        canvasCtx.arc(pt.x * videoWidth, pt.y * videoHeight, 1.5, 0, 2 * Math.PI);
                        canvasCtx.fill();
                    }
                }
            }
            canvasCtx.restore();
        }

        // Process with Drowsiness Detector
        if (detectorRef.current) {
            const lms = (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0)
                ? results.multiFaceLandmarks[0]
                : null;

            // If we have landmarks, they are finding the face in the raw stream.
            // We only set NO FACE if actually empty.
            if (!lms) {
                setStatus('NO FACE DETECTED');
            } else if (status === 'NO FACE DETECTED') {
                setStatus('OK');
            }

            const state = detectorRef.current.processFrame(lms, videoWidth, videoHeight);

            // Sync state to UI safely
            setDrowsyScore(state.riskScore || 0);
            setEar((state.ear || 0).toFixed(3)); // More precision for feedback
            setBlinkRate(Math.floor(state.blinkRate || 0));

            if (state.totalBlinks > detectorRef.current._prevBlinks) {
                setLastBlinkTime(Date.now());
            }
            detectorRef.current._prevBlinks = state.totalBlinks;
        }
    };

    const triggerMockSOS = () => {
        setSosActive(true);
        setSosCountdown(30);
        const interval = setInterval(() => {
            setSosCountdown(prev => {
                if (prev <= 1) {
                    clearInterval(interval);
                    setSosActive(false);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
    };

    useEffect(() => {
        return () => {
            stopMonitoring();
        };
    }, []);

    return (
        <div className="flex flex-col h-[calc(100vh-theme(spacing.24))] md:h-[calc(100vh-theme(spacing.8))] max-w-6xl mx-auto gap-4 relative animate-in fade-in duration-500">
            {/* Top Status Bar */}
            <div className="flex items-center justify-between p-4 bg-card/60 backdrop-blur-xl border border-border/50 rounded-2xl shadow-lg">
                <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${isActive ? 'bg-green-500/20 text-green-400 animate-pulse' : 'bg-muted text-muted-foreground'}`}>
                        <Activity className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="font-semibold leading-tight">System Status</h2>
                        <p className="text-xs text-muted-foreground">{isActive ? `Monitoring • ${status}` : 'Standby'}</p>
                    </div>
                </div>

                {isActive ? (
                    <Button variant="destructive" onClick={stopMonitoring} className="rounded-full px-6 shadow-[0_0_15px_rgba(239,68,68,0.3)]">End Trip</Button>
                ) : (
                    <Button onClick={startMonitoring} className="bg-cyan-500 hover:bg-cyan-400 text-slate-900 rounded-full px-6 font-semibold shadow-[0_0_15px_rgba(34,211,238,0.3)] duration-300">
                        <Camera className="w-4 h-4 mr-2" /> Start Monitoring
                    </Button>
                )}
            </div>

            {/* Main View Area */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[400px]">
                {/* Camera Feed Context (Left 2/3) */}
                <div className="lg:col-span-2 relative bg-black/50 border border-border/50 rounded-3xl overflow-hidden flex flex-col items-center justify-center group shadow-inner">
                    <video
                        ref={videoRef}
                        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${isActive ? 'opacity-100' : 'opacity-0'}`}
                        playsInline
                        muted
                        style={{ transform: 'scaleX(-1)' }}
                    />
                    <div
                        className={`absolute inset-0 w-full h-full transition-opacity duration-700 ${isActive ? 'opacity-100' : 'opacity-0'}`}
                        style={{ transform: 'scaleX(-1)' }}
                    >
                        <canvas
                            ref={canvasRef}
                            className="w-full h-full object-cover pointer-events-none"
                        />
                    </div>

                    {/* Blink Indicator Overlay */}
                    {Date.now() - lastBlinkTime < 400 && (
                        <div className="absolute top-10 right-10 bg-cyan-500/90 text-slate-900 px-6 py-2 rounded-full font-black text-xl animate-bounce shadow-[0_0_20px_rgba(34,211,238,0.5)] z-20 border-2 border-white/20">
                            BLINK!
                        </div>
                    )}

                    {!isActive && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground">
                            <Camera className="w-12 h-12 mb-4 opacity-50" />
                            <p>Camera is offline. Start monitoring to begin.</p>
                        </div>
                    )}

                    {isActive && status === 'CALIBRATING' && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm z-10 transition-all duration-300">
                            <div className="text-center space-y-4 max-w-xs w-full px-6">
                                <div className="w-16 h-16 border-4 border-cyan-500 border-b-transparent rounded-full animate-spin mx-auto" />
                                <p className="text-cyan-400 text-xl font-medium tracking-wide">Calibrating Face Mesh...</p>
                                <Progress value={calibProgress * 100} className="h-2 bg-slate-800" />
                                <p className="text-sm text-slate-300">Please look straight ahead and blink normally</p>
                            </div>
                        </div>
                    )}
                </div>

                {/* Telemetry Sidebar (Right 1/3) */}
                <div className="flex flex-col gap-4">
                    {/* Drowsiness Panel */}
                    <Card className="flex-1 bg-card/40 backdrop-blur-md border-border/50 p-5 flex flex-col justify-between shadow-lg">
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="font-semibold flex items-center gap-2 text-slate-100"><Activity className="w-4 h-4 text-cyan-400" /> Drowsiness</h3>
                                <Badge variant="outline" className={drowsyScore > 60 ? 'text-orange-400 border-orange-400 bg-orange-400/10' : 'text-green-400 border-green-400 bg-green-400/10'}>
                                    {drowsyScore > 60 ? 'Elevated' : 'Normal'}
                                </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground mb-4">Risk Score</p>
                            <Progress value={drowsyScore} className={`h-3 ${drowsyScore > 80 ? 'bg-red-950 [&>div]:bg-red-500' : drowsyScore > 60 ? 'bg-orange-950 [&>div]:bg-orange-500' : '[&>div]:bg-cyan-500'}`} />
                        </div>

                        <div className="grid grid-cols-2 gap-3 mt-6">
                            <div className="bg-background/60 p-3 rounded-xl border border-border/50 text-center shadow-inner">
                                <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider">Blinks</p>
                                <p className="text-2xl font-bold text-slate-100">{blinkRate}<span className="text-xs text-muted-foreground font-normal ml-1">/min</span></p>
                            </div>
                            <div className="bg-background/60 p-3 rounded-xl border border-border/50 text-center shadow-inner">
                                <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider">EAR</p>
                                <p className="text-2xl font-bold text-slate-100">{ear}</p>
                            </div>
                        </div>
                    </Card>

                    {/* Crash/Telemetry Panel */}
                    <Card className="flex-1 bg-card/40 backdrop-blur-md border-border/50 p-5 flex flex-col justify-between relative overflow-hidden shadow-lg">
                        {gForce > 2 && <div className="absolute inset-0 bg-red-500/10 animate-pulse pointer-events-none" />}

                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="font-semibold flex items-center gap-2 text-slate-100"><ShieldAlert className="w-4 h-4 text-purple-400" /> Telemetry</h3>
                                <Badge variant="outline" className={gForce > 3 ? 'text-red-400 border-red-400 bg-red-400/10' : 'text-slate-400 border-slate-600'}>
                                    {gForce.toFixed(2)} G
                                </Badge>
                            </div>
                        </div>

                        <div className="flex items-end justify-between mt-auto">
                            <div>
                                <p className="text-sm text-muted-foreground mb-1 uppercase tracking-wider">Current Speed</p>
                                <p className="text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-white to-slate-400">
                                    {speed} <span className="text-lg font-medium text-muted-foreground">km/h</span>
                                </p>
                            </div>

                            <Button size="icon" variant="outline" className="h-12 w-12 rounded-full border-red-500/30 text-red-500 hover:bg-red-500/20 hover:text-red-400 transition-colors" onClick={triggerMockSOS} title="Test SOS">
                                <AlertTriangle className="w-6 h-6" />
                            </Button>
                        </div>
                    </Card>
                </div>
            </div>

            {/* SOS Modal Overlay */}
            {sosActive && (
                <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-background/95 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-300">
                    <div className="max-w-md w-full bg-red-950/40 border border-red-500/50 rounded-3xl p-8 text-center relative overflow-hidden flex flex-col items-center">

                        <div className="absolute top-0 left-0 w-full h-1 bg-red-500/20">
                            <div className="h-full bg-red-500 transition-all duration-1000 ease-linear" style={{ width: `${(sosCountdown / 30) * 100}%` }} />
                        </div>

                        <div className="w-24 h-24 bg-red-500/20 rounded-full flex items-center justify-center mb-6 animate-pulse">
                            <ShieldAlert className="w-12 h-12 text-red-400" />
                        </div>

                        <h2 className="text-3xl font-extrabold text-red-400 mb-2">Crash Detected!</h2>
                        <p className="text-slate-300 mb-8">Calling emergency contacts and broadcasting your location in</p>

                        <div className="text-7xl font-black text-white mb-10 drop-shadow-[0_0_20px_rgba(248,113,113,0.8)]">
                            {sosCountdown}
                        </div>

                        <div className="flex flex-col w-full gap-3 relative z-10">
                            <Button size="lg" className="w-full bg-red-600 hover:bg-red-500 text-white h-14 text-lg font-bold shadow-[0_0_20px_rgba(220,38,38,0.4)]" onClick={() => setSosCountdown(1)}>
                                <PhoneCall className="w-5 h-5 mr-2" /> Call Now
                            </Button>
                            <Button size="lg" variant="outline" className="w-full h-14 border-slate-600 text-slate-300 hover:bg-slate-800" onClick={() => setSosActive(false)}>
                                <X className="w-5 h-5 mr-2" /> I'm Okay (Cancel)
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
