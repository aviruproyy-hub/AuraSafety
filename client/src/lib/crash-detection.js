/**
 * ══════════════════════════════════════════════════════════
 *  AuraSafety — Crash Detection Module
 *  Exported as ES Module for React
 * ══════════════════════════════════════════════════════════
 */

export class CrashDetector {
    constructor(opts = {}) {
        // ── Thresholds (m/s²) ───────────────────────────────
        this.MINOR_G = 3.0;
        this.MODERATE_G = 5.0;
        this.SEVERE_G = 8.0;
        this.G = 9.81;

        // ── Gyroscope ───────────────────────────────────────
        this.GYRO_TUMBLE_THRESHOLD = 500;

        // ── Audio ───────────────────────────────────────────
        this.AUDIO_IMPACT_THRESHOLD = 0.75;

        // ── Speed gating ────────────────────────────────────
        this.MIN_SPEED_KMH = opts.minSpeedKmh || 10;

        // ── Timing ──────────────────────────────────────────
        this.DECEL_WINDOW_MS = 500;
        this.DEBOUNCE_S = 30;
        this.SOS_COUNTDOWN_S = opts.sosCountdown || 30;
        this.BUFFER_SIZE = 50;
        this.MULTI_SENSOR_WINDOW = 800;

        // ── State ───────────────────────────────────────────
        this.accelBuffer = [];
        this.gyroBuffer = [];
        this.audioSpikeT = 0;
        this.lastCrashT = 0;
        this.crashed = false;
        this.crashSeverity = null;
        this.currentGForce = 0;
        this.peakGForce = 0;

        // ── GPS state ───────────────────────────────────────
        this.currentSpeedKmh = 0;
        this.lastKnownPosition = null;
        this.lastKnownAddress = null;
        this.locationHistory = [];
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

        this.emergencyContacts = [];
        this.driverName = 'Driver';
        this.falseAlarms = [];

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

    async start() {
        await this._initAccelerometer();
        this._initGPS();
        await this._initAudioDetection();
        console.log('[CrashDetector] Started.', this.sensors);
    }

    stop() {
        if (this.gpsWatchId !== null) {
            navigator.geolocation.clearWatch(this.gpsWatchId);
            this.gpsWatchId = null;
        }
        if (this._micStream) {
            this._micStream.getTracks().forEach(t => t.stop());
            this._micStream = null;
        }
        this.cancelSOS();
    }

    triggerManualSOS() {
        this.crashSeverity = 'MANUAL';
        this._startSOSCountdown();
    }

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
    }

    callEmergency() {
        if (this.emergencyContacts.length) {
            window.location.href = `tel:${this.emergencyContacts[0].phone}`;
        }
    }

    setContacts(contacts) {
        this.emergencyContacts = contacts;
    }

    setDriverName(name) {
        this.driverName = name;
    }

    async _initAccelerometer() {
        if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
            try {
                const perm = await DeviceMotionEvent.requestPermission();
                if (perm !== 'granted') return;
            } catch (e) {
                return;
            }
        }
        if (typeof DeviceMotionEvent === 'undefined') return;

        window.addEventListener('devicemotion', (e) => this._onDeviceMotion(e), true);
        this.sensors.accelerometer = true;
        this._notifySensors();
    }

    _onDeviceMotion(event) {
        const now = Date.now();
        const accel = event.accelerationIncludingGravity || event.acceleration;
        if (accel && accel.x != null) {
            const mag = Math.sqrt(accel.x ** 2 + accel.y ** 2 + accel.z ** 2);
            const linear = Math.abs(mag - this.G);
            const gForce = linear / this.G;
            this.currentGForce = gForce;
            this.peakGForce = Math.max(this.peakGForce, gForce);
            this.accelBuffer.push({ t: now, mag: linear, g: gForce });
            if (this.accelBuffer.length > this.BUFFER_SIZE) this.accelBuffer.shift();
            this.onGForceUpdate(gForce);
        }

        const rot = event.rotationRate;
        if (rot && rot.alpha != null) {
            if (!this.sensors.gyroscope) {
                this.sensors.gyroscope = true;
                this._notifySensors();
            }
            const gyroMag = Math.sqrt(rot.alpha ** 2 + rot.beta ** 2 + rot.gamma ** 2);
            this.gyroBuffer.push({ t: now, mag: gyroMag });
            if (this.gyroBuffer.length > this.BUFFER_SIZE) this.gyroBuffer.shift();
        }

        this._evaluateCrash(now);
    }

    _initGPS() {
        if (!navigator.geolocation) return;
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
        if (coords.speed != null && coords.speed >= 0) {
            this.currentSpeedKmh = coords.speed * 3.6;
            this.onSpeedUpdate(this.currentSpeedKmh);
        }
        this.lastKnownPosition = {
            lat: coords.latitude, lng: coords.longitude,
            accuracy: coords.accuracy, speed: coords.speed,
            heading: coords.heading, t: Date.now()
        };
        this.locationHistory.push(this.lastKnownPosition);
        if (this.locationHistory.length > 100) this.locationHistory.shift();
        this._reverseGeocode(coords.latitude, coords.longitude);
        this.onLocationUpdate(this.lastKnownPosition);
    }

    async _reverseGeocode(lat, lng) {
        try {
            const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16`);
            if (resp.ok) {
                const data = await resp.json();
                this.lastKnownAddress = data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
            }
        } catch {
            this.lastKnownAddress = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        }
    }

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
            this._audioLoop();
        } catch (e) {
            console.warn('[CrashDetector] Microphone access denied');
        }
    }

    _audioLoop() {
        if (!this._analyser) return;
        this._analyser.getByteFrequencyData(this._audioData);
        let sum = 0;
        for (let i = 0; i < this._audioData.length; i++) {
            const v = this._audioData[i] / 255;
            sum += v * v;
        }
        const rms = Math.sqrt(sum / this._audioData.length);
        if (rms > this.AUDIO_IMPACT_THRESHOLD) this.audioSpikeT = Date.now();
        requestAnimationFrame(() => this._audioLoop());
    }

    _evaluateCrash(now) {
        if (now - this.lastCrashT < this.DEBOUNCE_S * 1000) return;
        if (this.sosActive) return;
        if (this.currentSpeedKmh > 0 && this.currentSpeedKmh < this.MIN_SPEED_KMH) return;

        const recentAccel = this.accelBuffer.filter(s => now - s.t < this.MULTI_SENSOR_WINDOW);
        if (recentAccel.length < 2) return;

        const peakG = Math.max(...recentAccel.map(s => s.g));
        if (peakG < this.MINOR_G) return;

        const spikeIdx = recentAccel.findIndex(s => s.g === peakG);
        const postSpike = recentAccel.slice(spikeIdx + 1);
        const hasDecel = postSpike.some(s => s.g < peakG * 0.3) || postSpike.length === 0;

        let sensorCount = 1;

        const recentGyro = this.gyroBuffer.filter(s => now - s.t < this.MULTI_SENSOR_WINDOW);
        const peakGyro = recentGyro.length ? Math.max(...recentGyro.map(s => s.mag)) : 0;
        if (peakGyro > this.GYRO_TUMBLE_THRESHOLD) sensorCount++;

        if (now - this.audioSpikeT < this.MULTI_SENSOR_WINDOW) sensorCount++;

        if (this.locationHistory.length >= 2) {
            const prevSpeeds = this.locationHistory.slice(-5).filter(p => p.speed != null && now - p.t < 5000);
            if (prevSpeeds.length >= 2) {
                const maxPrevSpeed = Math.max(...prevSpeeds.map(p => (p.speed || 0) * 3.6));
                if (maxPrevSpeed > 20 && this.currentSpeedKmh < 5) sensorCount++;
            }
        }

        let severity = null;
        if (peakG >= this.SEVERE_G && (hasDecel || sensorCount >= 2)) severity = 'SEVERE';
        else if (peakG >= this.MODERATE_G && sensorCount >= 2) severity = 'MODERATE';
        else if (peakG >= this.MINOR_G && sensorCount >= 2 && hasDecel) severity = 'MINOR';

        if (!severity) return;

        this.crashed = true;
        this.crashSeverity = severity;
        this.lastCrashT = now;

        const event = {
            severity, peakG: peakG.toFixed(2), peakGyro: peakGyro.toFixed(1),
            sensors: sensorCount, speed: this.currentSpeedKmh.toFixed(1),
            lat: this.lastKnownPosition?.lat, lng: this.lastKnownPosition?.lng,
            address: this.lastKnownAddress, t: now,
        };

        this.onCrashDetected(severity, event);
        if (navigator.vibrate) navigator.vibrate([500, 200, 500, 200, 1000]);
        this._startSOSCountdown();
    }

    _startSOSCountdown() {
        if (this.sosActive) return;
        this.sosActive = true;
        this.sosCountdown = this.SOS_COUNTDOWN_S;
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
                if (navigator.vibrate) navigator.vibrate(100);
            }
        }, 1000);
    }

    _executeEmergencyActions() {
        const loc = this.lastKnownPosition;
        const addr = this.lastKnownAddress || 'Unknown location';
        const event = {
            severity: this.crashSeverity, location: loc, address: addr,
            time: new Date().toISOString(), driverName: this.driverName,
        };

        this.onSOSSent(event);
        if (this.crashSeverity === 'SEVERE' && this.emergencyContacts.length) {
            setTimeout(() => window.location.href = `tel:${this.emergencyContacts[0].phone}`, 2000);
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
            for (let i = 0; i < 6; i++) {
                play(1200, now + i * 0.4, 0.2);
                play(800, now + i * 0.4 + 0.2, 0.2);
            }
        } catch (e) {
            // Audio context failed
        }
    }
}
