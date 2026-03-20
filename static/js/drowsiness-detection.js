/**
 * ══════════════════════════════════════════════════════════
 *  AuraSafety — Drowsiness Detection Module
 *  Direct port of claude.py algorithms to browser JavaScript
 *  Uses MediaPipe Face Mesh (468-point mesh)
 * ══════════════════════════════════════════════════════════
 */

class DrowsinessDetector {
    constructor(opts = {}) {
        // ── Configuration (matching claude.py) ──────────────
        this.EAR_CALIBRATION_FACTOR = 0.75;
        this.DROWSY_TIME_THRESHOLD = 1.5;   // seconds eyes closed → DROWSY
        this.EAR_SMOOTH_LEN = 10;
        this.BLINK_REOPEN_MAX_S = 0.5;
        this.BLINK_WINDOW_S = 60.0;
        this.LOW_BLINK_RATE = 8;
        this.MAR_THRESHOLD = 0.60;
        this.MAR_SMOOTH_LEN = 5;
        this.YAWN_BURST_COUNT = 3;
        this.YAWN_BURST_WINDOW = 60.0;
        this.PERCLOS_WINDOW_S = 30;
        this.PERCLOS_ALERT = 0.25;
        this.HEAD_DROP_THRESHOLD = 30;    // pixels
        this.HEAD_NOD_THRESHOLD = 20;
        this.HEAD_DRIFT_ALPHA = 0.002;
        this.CALIBRATION_DURATION = 5;     // seconds
        this.BREAK_REMINDER_EPISODES = 3;

        // Risk weights (sum = 100)
        this.RISK_W_PERCLOS = 35;
        this.RISK_W_BLINK_RATE = 20;
        this.RISK_W_YAWN_RATE = 20;
        this.RISK_W_EPISODES = 25;

        // ── MediaPipe landmark indices ──────────────────────
        this.LEFT_EYE = [362, 385, 387, 263, 373, 380];
        this.RIGHT_EYE = [33, 160, 158, 133, 153, 144];
        this.MOUTH = [13, 14, 78, 308];
        this.NOSE_TIP = 1;
        this.CHIN = 152;

        // ── Calibration ─────────────────────────────────────
        this.calibrated = false;
        this.calibValues = [];
        this.calibStart = null;
        this.earThreshold = null;
        this.baselineNoseY = null;
        this.baselineChinY = null;

        // ── Rolling buffers ─────────────────────────────────
        this.earBuffer = [];
        this.marBuffer = [];
        this.perclosDeque = [];   // [{t, closed}]
        this.blinkDeque = [];   // [timestamp]

        // ── Drowsiness state ────────────────────────────────
        this.drowsyStartT = null;
        this.inDrowsyEpisode = false;
        this.drowsyEpisodeCount = 0;
        this.microsleepDurations = [];
        this.episodeStartT = null;

        // ── Blink state ─────────────────────────────────────
        this.eyeClosedStart = null;
        this.totalBlinks = 0;

        // ── Yawn state ──────────────────────────────────────
        this.yawnCount = 0;
        this.yawnTimestamps = [];
        this.prevMarState = false;

        // ── Exposed readings ────────────────────────────────
        this.ear = 0;
        this.mar = 0;
        this.perclos = 0;
        this.blinkRate = 15;
        this.yawnsRecent = 0;
        this.riskScore = 0;
        this.status = 'INITIALIZING';
        this.headDrop = false;
        this.headNod = false;

        // ── Session ─────────────────────────────────────────
        this.sessionStart = null;
        this.calibProgress = 0;
        this.showBreak = false;

        // ── Callbacks ───────────────────────────────────────
        this.onDrowsyAlert = opts.onDrowsyAlert || (() => { });
        this.onYawnBurstAlert = opts.onYawnBurstAlert || (() => { });
        this.onStatusChange = opts.onStatusChange || (() => { });
        this.onCalibProgress = opts.onCalibProgress || (() => { });
        this.onCalibComplete = opts.onCalibComplete || (() => { });

        // ── Audio (Web Audio API) ──────────────────────────
        this._audioCtx = null;
        this._lastDrowsy = 0;
        this._lastYawn = 0;
        this.DROWSY_COOLDOWN = 4.0;
        this.YAWN_COOLDOWN = 10.0;
    }

    /* ─── Public API ───────────────────────────────────── */

    start() {
        this.sessionStart = this._now();
        this.calibStart = this._now();
        this.status = 'CALIBRATING';
        this.calibrated = false;
        this.calibValues = [];
        this._ensureAudio();
    }

    /**
     * Process one frame of face landmarks.
     * @param {Array} landmarks - MediaPipe normalized landmarks [{x,y,z},…]
     * @param {number} w - frame width in pixels
     * @param {number} h - frame height in pixels
     * @returns {object} Current detection state
     */
    processFrame(landmarks, w, h) {
        if (!landmarks || landmarks.length < 468) {
            this._handleNoFace();
            return this.getState();
        }

        // Convert normalized → pixel coords
        const lm = landmarks.map(p => [p.x * w, p.y * h]);

        const leftEye = this.LEFT_EYE.map(i => lm[i]);
        const rightEye = this.RIGHT_EYE.map(i => lm[i]);
        const mouthPts = this.MOUTH.map(i => lm[i]);
        const nose = lm[this.NOSE_TIP];
        const chin = lm[this.CHIN];

        const rawEar = (this._calcEAR(leftEye) + this._calcEAR(rightEye)) / 2;
        const rawMar = this._calcMAR(mouthPts);
        const now = this._now();

        // ── Calibration phase ──────────────────────────────
        if (!this.calibrated) {
            return this._handleCalibration(rawEar, rawMar, nose, chin, now);
        }

        // ── Smoothing ──────────────────────────────────────
        this.earBuffer.push(rawEar);
        if (this.earBuffer.length > this.EAR_SMOOTH_LEN) this.earBuffer.shift();
        this.marBuffer.push(rawMar);
        if (this.marBuffer.length > this.MAR_SMOOTH_LEN) this.marBuffer.shift();

        this.ear = this._mean(this.earBuffer);
        this.mar = this._mean(this.marBuffer);

        const isClosed = this.ear < this.earThreshold;
        let status = 'OK';

        // ── Blink detection ────────────────────────────────
        this._detectBlinks(isClosed, now);

        // ── PERCLOS ────────────────────────────────────────
        this.perclosDeque.push({ t: now, closed: isClosed });
        while (this.perclosDeque.length && now - this.perclosDeque[0].t > this.PERCLOS_WINDOW_S) {
            this.perclosDeque.shift();
        }
        if (this.perclosDeque.length) {
            this.perclos = this.perclosDeque.filter(d => d.closed).length / this.perclosDeque.length;
        }

        // ── Drowsiness detection ───────────────────────────
        if (isClosed) {
            if (this.drowsyStartT === null) {
                this.drowsyStartT = now;
                this.episodeStartT = now;
            } else if (now - this.drowsyStartT > this.DROWSY_TIME_THRESHOLD) {
                status = 'ALERT';
                if (!this.inDrowsyEpisode) {
                    this.drowsyEpisodeCount++;
                    this.inDrowsyEpisode = true;
                }
                this._fireDrowsyAlert(now);
            }
        } else {
            if (this.inDrowsyEpisode && this.episodeStartT !== null) {
                this.microsleepDurations.push(now - this.episodeStartT);
            }
            this.drowsyStartT = null;
            this.inDrowsyEpisode = false;
            this.episodeStartT = null;
        }

        // PERCLOS fatigue flag
        if (this.perclos >= this.PERCLOS_ALERT && status === 'OK') {
            status = 'FATIGUED';
        }

        // Low blink rate flag
        if (this.blinkRate < this.LOW_BLINK_RATE && status === 'OK') {
            status = 'LOW BLINKS';
        }

        // ── Yawn detection ─────────────────────────────────
        const mouthOpen = this.mar > this.MAR_THRESHOLD;
        if (mouthOpen && !this.prevMarState) {
            this.yawnCount++;
            this.yawnTimestamps.push(now);
        }
        while (this.yawnTimestamps.length && now - this.yawnTimestamps[0] > this.YAWN_BURST_WINDOW) {
            this.yawnTimestamps.shift();
        }
        this.yawnsRecent = this.yawnTimestamps.length;

        if (this.yawnsRecent >= this.YAWN_BURST_COUNT) {
            if (['OK', 'YAWNING', 'LOW BLINKS', 'FATIGUED'].includes(status)) {
                status = 'YAWN ALERT';
            }
            this._fireYawnAlert(now);
        }
        this.prevMarState = mouthOpen;
        if (mouthOpen && status === 'OK') status = 'YAWNING';

        // ── Head movement ──────────────────────────────────
        this.headDrop = false;
        this.headNod = false;
        if (status === 'OK' && this.baselineNoseY !== null) {
            this.baselineNoseY += this.HEAD_DRIFT_ALPHA * (nose[1] - this.baselineNoseY);
            this.baselineChinY += this.HEAD_DRIFT_ALPHA * (chin[1] - this.baselineChinY);
        }
        if (this.baselineNoseY !== null) {
            const noseDy = nose[1] - this.baselineNoseY;
            const chinDy = chin[1] - this.baselineChinY;
            if (noseDy > this.HEAD_DROP_THRESHOLD) {
                this.headDrop = true;
                if (status === 'OK') status = 'ALERT';
                this._fireDrowsyAlert(now);
            }
            if (chinDy < -this.HEAD_NOD_THRESHOLD) {
                this.headNod = true;
                if (status === 'OK') status = 'ALERT';
            }
        }

        // ── Risk score ─────────────────────────────────────
        this.riskScore = this._calcRisk();
        this.showBreak = this.drowsyEpisodeCount >= this.BREAK_REMINDER_EPISODES || this.riskScore >= 70;

        // ── Status update ──────────────────────────────────
        const prev = this.status;
        this.status = status;
        if (status !== prev) this.onStatusChange(status, prev);

        return this.getState();
    }

    getState() {
        const elapsed = this.sessionStart ? this._now() - this.sessionStart : 0;
        return {
            ear: this.ear,
            mar: this.mar,
            perclos: this.perclos,
            blinkRate: this.blinkRate,
            riskScore: this.riskScore,
            yawnCount: this.yawnCount,
            yawnsRecent: this.yawnsRecent,
            episodes: this.drowsyEpisodeCount,
            totalBlinks: this.totalBlinks,
            elapsed,
            status: this.status,
            earThreshold: this.earThreshold || 0.2,
            calibrated: this.calibrated,
            calibProgress: this.calibProgress,
            headDrop: this.headDrop,
            headNod: this.headNod,
            showBreak: this.showBreak,
        };
    }

    /* ─── Private helpers ──────────────────────────────── */

    _now() { return performance.now() / 1000; }

    _mean(arr) {
        if (!arr.length) return 0;
        return arr.reduce((a, b) => a + b, 0) / arr.length;
    }

    _dist(p1, p2) {
        return Math.sqrt((p1[0] - p2[0]) ** 2 + (p1[1] - p2[1]) ** 2);
    }

    _calcEAR(eye) {
        const v1 = this._dist(eye[1], eye[5]);
        const v2 = this._dist(eye[2], eye[4]);
        const h = this._dist(eye[0], eye[3]);
        return h > 0 ? (v1 + v2) / (2.0 * h) : 0;
    }

    _calcMAR(mouth) {
        const v = this._dist(mouth[0], mouth[1]);
        const h = this._dist(mouth[2], mouth[3]);
        return h > 0 ? v / h : 0;
    }

    _calcRisk() {
        const p = Math.min(this.perclos / 0.50, 1.0);
        const b = Math.max(0, Math.min(1 - this.blinkRate / this.LOW_BLINK_RATE, 1.0));
        const y = Math.min(this.yawnsRecent / (this.YAWN_BURST_COUNT * 2), 1.0);
        const e = Math.min(this.drowsyEpisodeCount / (this.BREAK_REMINDER_EPISODES * 2), 1.0);
        return Math.round(
            p * this.RISK_W_PERCLOS +
            b * this.RISK_W_BLINK_RATE +
            y * this.RISK_W_YAWN_RATE +
            e * this.RISK_W_EPISODES
        );
    }

    _handleNoFace() {
        const now = this._now();
        this.drowsyStartT = null;
        this.inDrowsyEpisode = false;
        this.eyeClosedStart = null;
        this.status = 'NO FACE';

        // Prune time-based deques
        while (this.yawnTimestamps.length && now - this.yawnTimestamps[0] > this.YAWN_BURST_WINDOW) {
            this.yawnTimestamps.shift();
        }
        while (this.blinkDeque.length && now - this.blinkDeque[0] > this.BLINK_WINDOW_S) {
            this.blinkDeque.shift();
        }
        this.yawnsRecent = this.yawnTimestamps.length;
    }

    _handleCalibration(rawEar, rawMar, nose, chin, now) {
        const elapsed = now - this.calibStart;
        const progress = Math.min(elapsed / this.CALIBRATION_DURATION, 1.0);
        this.calibProgress = progress;
        this.onCalibProgress(progress);

        if (elapsed < this.CALIBRATION_DURATION) {
            this.calibValues.push(rawEar);
            this.status = 'CALIBRATING';
            this.ear = rawEar;
            this.mar = rawMar;
        } else {
            if (this.calibValues.length < 5) {
                // Not enough data — restart
                this.calibValues = [];
                this.calibStart = now;
                console.warn('[Drowsiness] Not enough calibration data — restarting.');
            } else {
                const baseline = this._mean(this.calibValues);
                this.earThreshold = Math.max(baseline * this.EAR_CALIBRATION_FACTOR, 0.12);
                this.baselineNoseY = nose[1];
                this.baselineChinY = chin[1];
                this.calibrated = true;
                this.status = 'OK';
                console.log(`[Drowsiness] Calibrated. EAR baseline=${baseline.toFixed(3)}, threshold=${this.earThreshold.toFixed(3)}`);
                this.onCalibComplete();
            }
        }
        return this.getState();
    }

    _detectBlinks(isClosed, now) {
        if (isClosed) {
            if (this.eyeClosedStart === null) this.eyeClosedStart = now;
        } else {
            if (this.eyeClosedStart !== null) {
                const dur = now - this.eyeClosedStart;
                if (dur <= this.BLINK_REOPEN_MAX_S) {
                    this.totalBlinks++;
                    this.blinkDeque.push(now);
                }
                this.eyeClosedStart = null;
            }
        }
        // Prune blink window
        while (this.blinkDeque.length && now - this.blinkDeque[0] > this.BLINK_WINDOW_S) {
            this.blinkDeque.shift();
        }
        this.blinkRate = this.blinkDeque.length * (60.0 / this.BLINK_WINDOW_S);
    }

    /* ─── Audio alerts (Web Audio API) ─────────────────── */

    _ensureAudio() {
        if (!this._audioCtx) {
            try {
                this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            } catch (e) {
                console.warn('[Audio] Web Audio not available:', e);
            }
        }
    }

    _playTone(freq, durS, vol = 0.6) {
        if (!this._audioCtx) return;
        const ctx = this._audioCtx;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.value = vol * 0.9;

        // Fade in/out to avoid clicks
        const now = ctx.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(vol * 0.9, now + 0.008);
        gain.gain.linearRampToValueAtTime(0, now + durS - 0.008);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durS);
    }

    _playSequence(segments) {
        let offset = 0;
        for (const [freq, dur, gap] of segments) {
            setTimeout(() => this._playTone(freq, dur), offset * 1000);
            offset += dur + gap;
        }
    }

    _fireDrowsyAlert(now) {
        if (now - this._lastDrowsy < this.DROWSY_COOLDOWN) return;
        this._lastDrowsy = now;
        this._ensureAudio();
        // Escalating siren (matching claude.py)
        this._playSequence([
            [1500, 0.14, 0.09],
            [1550, 0.12, 0.08],
            [1600, 0.10, 0.07],
            [1700, 0.08, 0.05],
            [1800, 0.07, 0.04],
            [1900, 0.06, 0.03],
            [2000, 0.70, 0.00],
        ]);
        this.onDrowsyAlert();
        // Vibrate if available
        if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]);
    }

    _fireYawnAlert(now) {
        if (now - this._lastYawn < this.YAWN_COOLDOWN) return;
        this._lastYawn = now;
        this._ensureAudio();
        // Descending chime (matching claude.py)
        this._playSequence([
            [880, 0.30, 0.12],
            [660, 0.30, 0.12],
            [440, 0.50, 0.00],
        ]);
        this.onYawnBurstAlert();
        if (navigator.vibrate) navigator.vibrate([150, 80, 150]);
    }
}
