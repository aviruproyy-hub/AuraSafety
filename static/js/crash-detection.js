/**
 * ══════════════════════════════════════════════════════════
 *  AuraSafety — Crash Detection Module
 *  Multi-sensor crash detection using DeviceMotion, GPS,
 *  gyroscope, and audio analysis.
 * ══════════════════════════════════════════════════════════
 */

class CrashDetector {
    constructor(opts = {}) {
        // ── Thresholds (m/s²) ───────────────────────────────
        this.MINOR_G = 3.0;   // 3 G
        this.MODERATE_G = 5.0;   // 5 G
        this.SEVERE_G = 8.0;   // 8 G
        this.G = 9.81;  // m/s² per G

        // ── Gyroscope ───────────────────────────────────────
        this.GYRO_TUMBLE_THRESHOLD = 500; // °/s → vehicle rollover

        // ── Audio ───────────────────────────────────────────
        this.AUDIO_IMPACT_THRESHOLD = 0.75; // normalized volume spike (0–1)

        // ── Speed gating ────────────────────────────────────
        this.MIN_SPEED_KMH = opts.minSpeedKmh || 10;

        // ── Timing ──────────────────────────────────────────
        this.DECEL_WINDOW_MS = 500;   // accel spike → decel must follow within this
        this.DEBOUNCE_S = 30;    // cooldown after crash alert
        this.SOS_COUNTDOWN_S = opts.sosCountdown || 30;
        this.BUFFER_SIZE = 50;    // ~1 second of samples at 50 Hz
        this.MULTI_SENSOR_WINDOW = 800;   // ms — sensors must agree within this window

        // ── State ───────────────────────────────────────────
        this.accelBuffer = [];   // [{t, mag}]
        this.gyroBuffer = [];   // [{t, mag}]
        this.audioSpikeT = 0;
        this.lastCrashT = 0;
        this.crashed = false;
        this.crashSeverity = null;  // 'MINOR' | 'MODERATE' | 'SEVERE'
        this.currentGForce = 0;
        this.peakGForce = 0;

        // ── GPS state ───────────────────────────────────────
        this.currentSpeedKmh = 0;
        this.lastKnownPosition = null;
        this.lastKnownAddress = null;
        this.locationHistory = [];  // offline cache
        this.gpsWatchId = null;

        // ── SOS state ───────────────────────────────────────
        this.sosActive = false;
        this.sosCountdown = 0;
        this.sosTimer = null;

        // ── Sensor status ───────────────────────────────────
        this.sensors = {
            accelerometer: false,
            gyroscope: false,
            gps: false,
            audio: false,
            location: false,
        };

        // ── Emergency contacts (localStorage) ───────────────
        this.emergencyContacts = [];
        this._loadContacts();

        // Settings
        this.driverName = localStorage.getItem('as_driverName') || '';
        this.falseAlarms = JSON.parse(localStorage.getItem('as_falseAlarms') || '[]');

        // ── Audio analysis ──────────────────────────────────
        this._audioCtx = null;
        this._analyser = null;
        this._audioData = null;
        this._micStream = null;

        // ── Callbacks ───────────────────────────────────────
        this.onCrashDetected = opts.onCrashDetected || (() => { });
        this.onSOSCountdown = opts.onSOSCountdown || (() => { });
        this.onSOSSent = opts.onSOSSent || (() => { });
        this.onSOSCancelled = opts.onSOSCancelled || (() => { });
        this.onSpeedUpdate = opts.onSpeedUpdate || (() => { });
        this.onGForceUpdate = opts.onGForceUpdate || (() => { });
        this.onSensorChange = opts.onSensorChange || (() => { });
        this.onLocationUpdate = opts.onLocationUpdate || (() => { });
    }

    /* ═══════════════════════════════════════════════════════
       PUBLIC API
       ═══════════════════════════════════════════════════════ */

    async start() {
        await this._initAccelerometer();
        this._initGPS();
        await this._initAudioDetection();
        console.log('[CrashDetector] Started. Sensors:', { ...this.sensors });
    }

    stop() {
        // Clear GPS watch
        if (this.gpsWatchId !== null) {
            navigator.geolocation.clearWatch(this.gpsWatchId);
            this.gpsWatchId = null;
        }
        // Stop mic
        if (this._micStream) {
            this._micStream.getTracks().forEach(t => t.stop());
            this._micStream = null;
        }
        // Clear SOS timer
        this.cancelSOS();
    }

    /** Manually trigger SOS (panic button) */
    triggerManualSOS() {
        this.crashSeverity = 'MANUAL';
        this._startSOSCountdown();
    }

    /** Cancel active SOS countdown */
    cancelSOS() {
        if (this.sosTimer) {
            clearInterval(this.sosTimer);
            this.sosTimer = null;
        }
        this.sosActive = false;
        this.sosCountdown = 0;
        this.crashed = false;
        this.crashSeverity = null;
        this.onSOSCancelled();
        // Record as false alarm for learning
        if (this._lastCrashEvent) {
            this.falseAlarms.push({ ...this._lastCrashEvent, cancelledAt: Date.now() });
            localStorage.setItem('as_falseAlarms', JSON.stringify(this.falseAlarms.slice(-50)));
            this._lastCrashEvent = null;
        }
    }

    /** Immediately call emergency number */
    callEmergency() {
        window.location.href = 'tel:112';
    }

    /** Call first emergency contact */
    callFirstContact() {
        if (this.emergencyContacts.length) {
            window.location.href = `tel:${this.emergencyContacts[0].phone}`;
        }
    }

    /* ─── Contact Management ───────────────────────────── */

    addContact(name, phone) {
        this.emergencyContacts.push({ name, phone });
        this._saveContacts();
    }

    removeContact(index) {
        this.emergencyContacts.splice(index, 1);
        this._saveContacts();
    }

    _loadContacts() {
        try {
            this.emergencyContacts = JSON.parse(localStorage.getItem('as_contacts') || '[]');
        } catch { this.emergencyContacts = []; }
    }

    _saveContacts() {
        localStorage.setItem('as_contacts', JSON.stringify(this.emergencyContacts));
    }

    /* ═══════════════════════════════════════════════════════
       ACCELEROMETER + GYROSCOPE (DeviceMotion API)
       ═══════════════════════════════════════════════════════ */

    async _initAccelerometer() {
        // iOS 13+ requires permission request
        if (typeof DeviceMotionEvent !== 'undefined' &&
            typeof DeviceMotionEvent.requestPermission === 'function') {
            try {
                const perm = await DeviceMotionEvent.requestPermission();
                if (perm !== 'granted') {
                    console.warn('[CrashDetector] DeviceMotion permission denied.');
                    return;
                }
            } catch (e) {
                console.warn('[CrashDetector] DeviceMotion permission error:', e);
                return;
            }
        }

        if (typeof DeviceMotionEvent === 'undefined') {
            console.warn('[CrashDetector] DeviceMotion not available (desktop browser).');
            return;
        }

        window.addEventListener('devicemotion', (e) => this._onDeviceMotion(e), true);
        this.sensors.accelerometer = true;
        this._notifySensors();
    }

    _onDeviceMotion(event) {
        const now = Date.now();

        // ── Accelerometer ───────────────────────────────────
        const accel = event.accelerationIncludingGravity || event.acceleration;
        if (accel && accel.x != null) {
            const x = accel.x || 0;
            const y = accel.y || 0;
            const z = accel.z || 0;
            const mag = Math.sqrt(x * x + y * y + z * z);

            // Subtract gravity (~9.81) to get linear acceleration
            const linear = Math.abs(mag - this.G);
            const gForce = linear / this.G;

            this.currentGForce = gForce;
            this.peakGForce = Math.max(this.peakGForce, gForce);

            this.accelBuffer.push({ t: now, mag: linear, g: gForce });
            if (this.accelBuffer.length > this.BUFFER_SIZE) this.accelBuffer.shift();

            this.onGForceUpdate(gForce);
        }

        // ── Gyroscope ───────────────────────────────────────
        const rot = event.rotationRate;
        if (rot && rot.alpha != null) {
            if (!this.sensors.gyroscope) {
                this.sensors.gyroscope = true;
                this._notifySensors();
            }
            const alpha = rot.alpha || 0;
            const beta = rot.beta || 0;
            const gamma = rot.gamma || 0;
            const gyroMag = Math.sqrt(alpha * alpha + beta * beta + gamma * gamma);

            this.gyroBuffer.push({ t: now, mag: gyroMag });
            if (this.gyroBuffer.length > this.BUFFER_SIZE) this.gyroBuffer.shift();
        }

        // ── Crash evaluation ────────────────────────────────
        this._evaluateCrash(now);
    }

    /* ═══════════════════════════════════════════════════════
       GPS SPEED + LOCATION
       ═══════════════════════════════════════════════════════ */

    _initGPS() {
        if (!navigator.geolocation) {
            console.warn('[CrashDetector] Geolocation not available.');
            return;
        }

        this.gpsWatchId = navigator.geolocation.watchPosition(
            (pos) => this._onGPSUpdate(pos),
            (err) => console.warn('[CrashDetector] GPS error:', err.message),
            { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
        );

        this.sensors.gps = true;
        this.sensors.location = true;
        this._notifySensors();
    }

    _onGPSUpdate(pos) {
        const coords = pos.coords;

        // Speed in m/s → km/h
        if (coords.speed != null && coords.speed >= 0) {
            this.currentSpeedKmh = coords.speed * 3.6;
            this.onSpeedUpdate(this.currentSpeedKmh);
        }

        // Store position
        this.lastKnownPosition = {
            lat: coords.latitude,
            lng: coords.longitude,
            accuracy: coords.accuracy,
            speed: coords.speed,
            heading: coords.heading,
            t: Date.now(),
        };

        // Offline cache (keep last 100)
        this.locationHistory.push(this.lastKnownPosition);
        if (this.locationHistory.length > 100) this.locationHistory.shift();

        // Update location display
        this._reverseGeocode(coords.latitude, coords.longitude);
        this.onLocationUpdate(this.lastKnownPosition);
    }

    async _reverseGeocode(lat, lng) {
        try {
            const resp = await fetch(
                `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16`,
                { headers: { 'Accept-Language': 'en' } }
            );
            if (resp.ok) {
                const data = await resp.json();
                this.lastKnownAddress = data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
            }
        } catch {
            this.lastKnownAddress = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        }
    }

    /* ═══════════════════════════════════════════════════════
       AUDIO IMPACT DETECTION (Web Audio API)
       ═══════════════════════════════════════════════════════ */

    async _initAudioDetection() {
        try {
            this._micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const source = this._audioCtx.createMediaStreamSource(this._micStream);
            this._analyser = this._audioCtx.createAnalyser();
            this._analyser.fftSize = 256;
            source.connect(this._analyser);
            this._audioData = new Uint8Array(this._analyser.frequencyBinCount);

            this.sensors.audio = true;
            this._notifySensors();

            // Poll audio levels
            this._audioLoop();
        } catch (e) {
            console.warn('[CrashDetector] Microphone access denied:', e.message);
        }
    }

    _audioLoop() {
        if (!this._analyser) return;
        this._analyser.getByteFrequencyData(this._audioData);
        // Compute RMS volume (0-1 normalized)
        let sum = 0;
        for (let i = 0; i < this._audioData.length; i++) {
            const v = this._audioData[i] / 255;
            sum += v * v;
        }
        const rms = Math.sqrt(sum / this._audioData.length);

        if (rms > this.AUDIO_IMPACT_THRESHOLD) {
            this.audioSpikeT = Date.now();
        }

        requestAnimationFrame(() => this._audioLoop());
    }

    /* ═══════════════════════════════════════════════════════
       CRASH EVALUATION — Multi-Sensor Fusion
       ═══════════════════════════════════════════════════════ */

    _evaluateCrash(now) {
        // Debounce
        if (now - this.lastCrashT < this.DEBOUNCE_S * 1000) return;
        if (this.sosActive) return;

        // Speed gating — don't trigger below threshold (parking bumps, speed breakers)
        if (this.currentSpeedKmh > 0 && this.currentSpeedKmh < this.MIN_SPEED_KMH) return;

        // ── Check accelerometer for impact spike ────────────
        const recentAccel = this.accelBuffer.filter(s => now - s.t < this.MULTI_SENSOR_WINDOW);
        if (recentAccel.length < 2) return;

        const peakG = Math.max(...recentAccel.map(s => s.g));
        if (peakG < this.MINOR_G) return;

        // ── Require deceleration after spike (filter phone drops) ──
        const spikeIdx = recentAccel.findIndex(s => s.g === peakG);
        const postSpike = recentAccel.slice(spikeIdx + 1);
        const hasDecel = postSpike.some(s => s.g < peakG * 0.3) || postSpike.length === 0;

        // For MINOR crashes, require at least 2 sensor confirmations
        let sensorCount = 1; // accelerometer is one

        // ── Gyroscope confirmation (vehicle tumble/rollover) ─
        const recentGyro = this.gyroBuffer.filter(s => now - s.t < this.MULTI_SENSOR_WINDOW);
        const peakGyro = recentGyro.length ? Math.max(...recentGyro.map(s => s.mag)) : 0;
        if (peakGyro > this.GYRO_TUMBLE_THRESHOLD) sensorCount++;

        // ── Audio confirmation (impact sound) ───────────────
        if (now - this.audioSpikeT < this.MULTI_SENSOR_WINDOW) sensorCount++;

        // ── GPS speed-drop confirmation ─────────────────────
        // Check if we had a recent GPS reading with speed, then it dropped suddenly
        if (this.locationHistory.length >= 2) {
            const recent = this.locationHistory.slice(-5);
            const prevSpeeds = recent.filter(p => p.speed != null && now - p.t < 5000);
            if (prevSpeeds.length >= 2) {
                const maxPrevSpeed = Math.max(...prevSpeeds.map(p => (p.speed || 0) * 3.6));
                if (maxPrevSpeed > 20 && this.currentSpeedKmh < 5) {
                    sensorCount++; // major speed drop
                }
            }
        }

        // ── Decision logic ──────────────────────────────────
        let severity = null;

        if (peakG >= this.SEVERE_G && (hasDecel || sensorCount >= 2)) {
            severity = 'SEVERE';
        } else if (peakG >= this.MODERATE_G && sensorCount >= 2) {
            severity = 'MODERATE';
        } else if (peakG >= this.MINOR_G && sensorCount >= 2 && hasDecel) {
            severity = 'MINOR';
        }

        if (!severity) return;

        // ── CRASH DETECTED ──────────────────────────────────
        this.crashed = true;
        this.crashSeverity = severity;
        this.lastCrashT = now;

        this._lastCrashEvent = {
            severity,
            peakG: peakG.toFixed(2),
            peakGyro: peakGyro.toFixed(1),
            sensors: sensorCount,
            speed: this.currentSpeedKmh.toFixed(1),
            lat: this.lastKnownPosition?.lat,
            lng: this.lastKnownPosition?.lng,
            address: this.lastKnownAddress,
            t: now,
        };

        console.warn(`[CrashDetector] CRASH DETECTED: ${severity} (${peakG.toFixed(1)}G, ${sensorCount} sensors confirmed)`);
        this.onCrashDetected(severity, this._lastCrashEvent);

        // Vibrate aggressively
        if (navigator.vibrate) navigator.vibrate([500, 200, 500, 200, 1000]);

        this._startSOSCountdown();
    }

    /* ═══════════════════════════════════════════════════════
       SOS COUNTDOWN + EMERGENCY ACTIONS
       ═══════════════════════════════════════════════════════ */

    _startSOSCountdown() {
        if (this.sosActive) return;
        this.sosActive = true;
        this.sosCountdown = this.SOS_COUNTDOWN_S;

        // Play alarm tone
        this._playAlarmTone();

        this.onSOSCountdown(this.sosCountdown, this.SOS_COUNTDOWN_S);

        this.sosTimer = setInterval(() => {
            this.sosCountdown--;

            if (this.sosCountdown <= 0) {
                clearInterval(this.sosTimer);
                this.sosTimer = null;
                this._executeEmergencyActions();
            } else {
                this.onSOSCountdown(this.sosCountdown, this.SOS_COUNTDOWN_S);
                // Brief vibrate each second
                if (navigator.vibrate) navigator.vibrate(100);
            }
        }, 1000);
    }

    _executeEmergencyActions() {
        const loc = this.lastKnownPosition;
        const addr = this.lastKnownAddress || 'Unknown location';

        const event = {
            severity: this.crashSeverity,
            location: loc,
            address: addr,
            time: new Date().toISOString(),
            driverName: this.driverName,
        };

        console.warn('[CrashDetector] SOS EXECUTED:', event);
        this.onSOSSent(event);

        // ── Send SMS via SMS URI scheme (opens SMS app) ─────
        if (this.emergencyContacts.length > 0) {
            const contact = this.emergencyContacts[0];
            const mapsUrl = loc ? `https://maps.google.com/?q=${loc.lat},${loc.lng}` : '';
            const body = encodeURIComponent(
                `🚨 EMERGENCY: ${this.driverName || 'Driver'} may have been in a crash!\n` +
                `Severity: ${this.crashSeverity}\n` +
                `Location: ${addr}\n` +
                `${mapsUrl}\n` +
                `Time: ${new Date().toLocaleString()}\n` +
                `— Sent by AuraSafety`
            );
            // Open SMS with pre-filled message
            const smsUrl = `sms:${contact.phone}?body=${body}`;
            window.open(smsUrl, '_blank');
        }

        // ── Auto-dial 112 for SEVERE crashes ────────────────
        if (this.crashSeverity === 'SEVERE') {
            setTimeout(() => {
                window.location.href = 'tel:112';
            }, 2000);
        }
    }

    _playAlarmTone() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const play = (freq, startT, dur) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'square';
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0.4, startT);
                gain.gain.linearRampToValueAtTime(0, startT + dur);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(startT);
                osc.stop(startT + dur);
            };

            const now = ctx.currentTime;
            // Urgent alternating siren
            for (let i = 0; i < 6; i++) {
                play(1200, now + i * 0.4, 0.2);
                play(800, now + i * 0.4 + 0.2, 0.2);
            }
        } catch (e) {
            console.warn('[CrashDetector] Alarm tone failed:', e);
        }
    }

    /* ─── Utility ──────────────────────────────────────── */

    _notifySensors() {
        this.onSensorChange({ ...this.sensors });
    }

    getLocationString() {
        if (!this.lastKnownPosition) return 'Location unavailable';
        const p = this.lastKnownPosition;
        const addr = this.lastKnownAddress || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
        return `📍 ${addr}\n` +
            `Accuracy: ±${Math.round(p.accuracy)}m`;
    }
}
