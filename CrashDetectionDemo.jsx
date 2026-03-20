import React, { useState, useEffect, useRef, useCallback } from 'react';

export default function CrashDetectionDemo() {
  const [isCrashDetected, setIsCrashDetected] = useState(false);
  const [countdown, setCountdown] = useState(15);
  const [alertConfirmed, setAlertConfirmed] = useState(false);
  const [isMonitoring, setIsMonitoring] = useState(true);
  const [gForce, setGForce] = useState(0);
  const [deviceMotionAvailable, setDeviceMotionAvailable] = useState(false);

  const audioContextRef = useRef(null);
  const countdownIntervalRef = useRef(null);

  // Check if DeviceMotionEvent is available
  useEffect(() => {
    setDeviceMotionAvailable(typeof DeviceMotionEvent !== 'undefined');
  }, []);

  // Play beep using Web Audio API
  const playBeep = useCallback(() => {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioContextRef.current = audioContext;

      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, audioContext.currentTime); // A5
      oscillator.frequency.exponentialRampToValueAtTime(440, audioContext.currentTime + 0.1);

      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.3);
    } catch (err) {
      console.warn('Audio playback failed:', err);
    }
  }, []);

  // Handle crash trigger
  const triggerCrash = useCallback(() => {
    if (isCrashDetected || alertConfirmed) return;

    playBeep();
    setIsCrashDetected(true);
    setIsMonitoring(false);
    setCountdown(15);

    // Start countdown
    countdownIntervalRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(countdownIntervalRef.current);
          setAlertConfirmed(true);
          setIsCrashDetected(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [isCrashDetected, alertConfirmed, playBeep]);

  // Cancel crash alert
  const cancelAlert = useCallback(() => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
    }
    setIsCrashDetected(false);
    setCountdown(15);
    setIsMonitoring(true);
    setAlertConfirmed(false);
  }, []);

  // Reset after alert confirmed
  const resetSystem = useCallback(() => {
    setAlertConfirmed(false);
    setIsMonitoring(true);
    setCountdown(15);
  }, []);

  // Listen to device motion events
  useEffect(() => {
    const handleMotion = (event) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;

      const x = acc.x || 0;
      const y = acc.y || 0;
      const z = acc.z || 0;

      const force = Math.sqrt(x * x + y * y + z * z) / 9.81;
      setGForce(force);

      if (force > 2.5 && isMonitoring && !alertConfirmed) {
        triggerCrash();
      }
    };

    if (deviceMotionAvailable) {
      window.addEventListener('devicemotion', handleMotion);
      return () => window.removeEventListener('devicemotion', handleMotion);
    }
  }, [deviceMotionAvailable, isMonitoring, alertConfirmed, triggerCrash]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-900 text-white p-6 font-sans">
      <div className="max-w-md mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold text-red-500">RoadGuard</h1>
          <p className="text-gray-400 text-sm">Crash Detection System</p>
        </div>

        {/* Status Badge */}
        <div className="flex justify-center">
          <div
            className={`px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2 ${
              isMonitoring && !alertConfirmed
                ? 'bg-green-900/50 text-green-400 border border-green-700'
                : 'bg-red-900/50 text-red-400 border border-red-700'
            }`}
          >
            {isMonitoring && !alertConfirmed ? '🟢 Monitoring' : '🔴 Crash Detected'}
          </div>
        </div>

        {/* G-Force Display */}
        <div className="bg-gray-800 rounded-xl p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-gray-400 text-sm">Current G-Force</span>
            <span
              className={`text-2xl font-mono font-bold ${
                gForce > 2.5 ? 'text-red-400' : 'text-green-400'
              }`}
            >
              {gForce.toFixed(2)}g
            </span>
          </div>
          <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                gForce > 2.5 ? 'bg-red-500' : 'bg-green-500'
              }`}
              style={{ width: `${Math.min((gForce / 4) * 100, 100)}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-gray-500">
            <span>0g</span>
            <span>2.5g (threshold)</span>
            <span>4g+</span>
          </div>
        </div>

        {/* Simulate Crash Button */}
        <button
          onClick={triggerCrash}
          disabled={isCrashDetected || alertConfirmed}
          className="w-full py-4 bg-red-600 hover:bg-red-700 disabled:bg-gray-700 disabled:cursor-not-allowed rounded-xl font-semibold transition-colors"
        >
          Simulate Crash
        </button>

        {/* Device Motion Status */}
        <div className="text-center text-xs text-gray-500">
          {deviceMotionAvailable
            ? 'DeviceMotion API available'
            : 'DeviceMotion API unavailable — use simulation button'}
        </div>

        {/* Crash Overlay */}
        {isCrashDetected && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-gray-800 rounded-2xl p-8 max-w-sm w-full space-y-6 text-center">
              <div className="text-6xl">🚨</div>
              <h2 className="text-2xl font-bold text-red-400">Crash Detected!</h2>
              <p className="text-gray-400">
                Emergency alert will be sent in
              </p>
              <div className="text-5xl font-mono font-bold text-red-500">
                {countdown}
              </div>
              <p className="text-gray-500 text-sm">seconds</p>
              <button
                onClick={cancelAlert}
                className="w-full py-3 bg-green-600 hover:bg-green-700 rounded-xl font-semibold transition-colors"
              >
                I'm okay — Cancel
              </button>
            </div>
          </div>
        )}

        {/* Alert Confirmed State */}
        {alertConfirmed && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-gray-800 rounded-2xl p-8 max-w-sm w-full space-y-6 text-center">
              <div className="text-6xl">✅</div>
              <h2 className="text-2xl font-bold text-green-400">Alert Confirmed</h2>
              <p className="text-gray-400">
                Emergency services have been notified.
              </p>
              <button
                onClick={resetSystem}
                className="w-full py-3 bg-gray-700 hover:bg-gray-600 rounded-xl font-semibold transition-colors"
              >
                Restart Monitoring
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
