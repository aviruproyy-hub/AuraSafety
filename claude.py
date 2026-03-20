"""
╔══════════════════════════════════════════════════════════╗
║         Advanced Driver Drowsiness Monitor v3           ║
╠══════════════════════════════════════════════════════════╣
║  Detection:  EAR · MAR · PERCLOS · Blink rate           ║
║              Head drop · Head nod · Yawn-burst           ║
║  Alerts:     Escalating siren (drowsy)                   ║
║              Descending chime (3 yawns / 60 s)           ║
║  Extras:     Fatigue risk score · Session CSV log        ║
║              Break reminder · Microsleep tracking        ║
╚══════════════════════════════════════════════════════════╝

Install:  pip install opencv-python mediapipe numpy pygame
Run:      python drowsiness_detector.py
Quit:     press  Q
"""

import csv
import os
import cv2
import mediapipe as mp
import numpy as np
import time
import platform
import threading
from collections import deque
from datetime import datetime
from math import sqrt

# ══════════════════════════════════════════════════════════
#  CONFIG  ── everything tunable lives here
# ══════════════════════════════════════════════════════════

# Camera
CAM_INDEX            = 1        # webcam index
CAM_WIDTH            = 640      # pixels — keep consistent for pixel-based thresholds
CAM_HEIGHT           = 480
CAM_FLIP             = True     # True = mirror (driver-facing cam)

# EAR / drowsiness
EAR_CALIBRATION_FACTOR  = 0.75  # threshold = baseline × this
DROWSY_TIME_THRESHOLD   = 1.5   # seconds eyes must stay closed → DROWSY
EAR_SMOOTH_LEN          = 10    # rolling mean window (frames)

# Blink detection
BLINK_REOPEN_MAX_S   = 0.5      # eye closure ≤ this = blink (not drowsy)
BLINK_WINDOW_S       = 60.0     # rolling window for blink-rate calculation
LOW_BLINK_RATE       = 8        # blinks/min below this = fatigue indicator

# MAR / yawns
MAR_THRESHOLD        = 0.60
MAR_SMOOTH_LEN       = 5
YAWN_BURST_COUNT     = 3        # yawns within window → burst alert
YAWN_BURST_WINDOW    = 60.0     # seconds

# PERCLOS
PERCLOS_WINDOW_S     = 30       # rolling seconds
PERCLOS_ALERT        = 0.25     # ≥25 % closed → FATIGUED

# Head movement
HEAD_DROP_THRESHOLD  = 30       # pixel drop in nose-Y → dropping
HEAD_NOD_THRESHOLD   = 20       # pixel rise in chin-Y → forward nod
HEAD_DRIFT_ALPHA     = 0.002    # EMA speed for baseline drift correction (0=no adapt)

# Calibration
CALIBRATION_DURATION = 5        # seconds

# Alerts
DROWSY_ALERT_COOLDOWN = 4.0
YAWN_ALERT_COOLDOWN   = 10.0

# Audio
SAMPLE_RATE          = 44100
MASTER_VOLUME        = 0.9

# Risk score weights  (must sum to 100)
RISK_W_PERCLOS       = 35
RISK_W_BLINK_RATE    = 20
RISK_W_YAWN_RATE     = 20
RISK_W_EPISODES      = 25

# Misc
BREAK_REMINDER_EPISODES = 3     # suggest break after N drowsy episodes
LOG_TO_CSV           = True     # write session events to CSV

# ══════════════════════════════════════════════════════════
#  Landmark Indices  (MediaPipe 468-point mesh)
# ══════════════════════════════════════════════════════════

LEFT_EYE  = [362, 385, 387, 263, 373, 380]
RIGHT_EYE = [33,  160, 158, 133, 153, 144]
MOUTH     = [13,  14,  78,  308]   # top, bottom, left-corner, right-corner
NOSE_TIP  = 1
CHIN      = 152

# ══════════════════════════════════════════════════════════
#  Audio Engine
# ══════════════════════════════════════════════════════════

_pygame_ok = False
try:
    import pygame
    import pygame.sndarray
    pygame.mixer.pre_init(SAMPLE_RATE, -16, 1, 512)
    pygame.mixer.init()
    pygame.mixer.set_num_channels(16)   # enough for both sequences simultaneously
    _pygame_ok = True
    print("[AUDIO] pygame initialised ✓")
except Exception as exc:
    print(f"[AUDIO] pygame unavailable ({exc}) — system beep fallback active.")


def _sine_wave(freq: float, dur_s: float,
               vol: float = 1.0, fade_ms: int = 8) -> np.ndarray:
    """Return mono 16-bit numpy sine buffer with click-free fade in/out."""
    n      = max(1, int(SAMPLE_RATE * dur_s))
    t      = np.linspace(0, dur_s, n, endpoint=False)
    wave   = np.sin(2.0 * np.pi * freq * t)
    fade_n = min(int(SAMPLE_RATE * fade_ms / 1000), n // 4)
    if fade_n > 0:
        ramp = np.linspace(0.0, 1.0, fade_n)
        wave[:fade_n]  *= ramp
        wave[-fade_n:] *= ramp[::-1]
    return (wave * vol * MASTER_VOLUME * 32767).astype(np.int16)


def _play_sequence(segments: list) -> None:
    """Play list of (freq_Hz, dur_s, gap_s). Blocking — run in daemon thread."""
    if not _pygame_ok:
        if platform.system() == "Windows":
            import winsound
            for freq, dur, gap in segments:
                winsound.Beep(int(freq), int(dur * 1000))
                if gap:
                    time.sleep(gap)
        else:
            for _ in segments:
                print("\a", end="", flush=True)
                time.sleep(0.15)
        return
    for freq, dur, gap in segments:
        sound = pygame.sndarray.make_sound(_sine_wave(freq, dur))
        sound.play()
        time.sleep(dur + gap)


# ── Drowsy: escalating siren ─────────────────────────────
# Beeps get shorter and higher-pitched, ending in a long klaxon.
_DROWSY_SEQ = [
    (1500, 0.14, 0.09),
    (1550, 0.12, 0.08),
    (1600, 0.10, 0.07),
    (1700, 0.08, 0.05),
    (1800, 0.07, 0.04),
    (1900, 0.06, 0.03),
    (2000, 0.70, 0.00),   # long blast
]

# ── Yawn-burst: descending advisory chime ────────────────
# Calm but clearly distinct — "pull over and rest".
_YAWN_SEQ = [
    (880, 0.30, 0.12),
    (660, 0.30, 0.12),
    (440, 0.50, 0.00),
]

_drown_lock = threading.Lock()
_yawn_lock  = threading.Lock()
_last_drown = 0.0
_last_yawn  = 0.0


def play_drowsy_alert() -> None:
    global _last_drown
    now = time.time()
    with _drown_lock:
        if now - _last_drown < DROWSY_ALERT_COOLDOWN:
            return
        _last_drown = now
    threading.Thread(target=_play_sequence, args=(_DROWSY_SEQ,), daemon=True).start()


def play_yawn_alert() -> None:
    global _last_yawn
    now = time.time()
    with _yawn_lock:
        if now - _last_yawn < YAWN_ALERT_COOLDOWN:
            return
        _last_yawn = now
    threading.Thread(target=_play_sequence, args=(_YAWN_SEQ,), daemon=True).start()


# ══════════════════════════════════════════════════════════
#  Geometry Utilities
# ══════════════════════════════════════════════════════════

def euclidean(p1, p2) -> float:
    return sqrt((p1[0] - p2[0]) ** 2 + (p1[1] - p2[1]) ** 2)


def calculate_EAR(eye) -> float:
    """Eye Aspect Ratio — Soukupova & Cech (2016)."""
    v1 = euclidean(eye[1], eye[5])
    v2 = euclidean(eye[2], eye[4])
    h  = euclidean(eye[0], eye[3])
    return (v1 + v2) / (2.0 * h) if h > 0 else 0.0


def calculate_MAR(mouth) -> float:
    """Mouth Aspect Ratio — vertical / horizontal."""
    v = euclidean(mouth[0], mouth[1])
    h = euclidean(mouth[2], mouth[3])
    return v / h if h > 0 else 0.0


def risk_score(perclos: float, blink_rate: float,
               yawns_recent: int, episodes: int) -> int:
    """
    Composite fatigue risk score 0–100.
    Each component is clamped to [0, 1] before weighting.
    """
    p = min(perclos / 0.50, 1.0)                          # 50 % PERCLOS = max
    b = max(0.0, min(1.0 - blink_rate / LOW_BLINK_RATE, 1.0))  # below LOW = bad
    y = min(yawns_recent / (YAWN_BURST_COUNT * 2), 1.0)   # 2× burst = max
    e = min(episodes / (BREAK_REMINDER_EPISODES * 2), 1.0)

    score = (p * RISK_W_PERCLOS +
             b * RISK_W_BLINK_RATE +
             y * RISK_W_YAWN_RATE +
             e * RISK_W_EPISODES)
    return int(round(score))


# ══════════════════════════════════════════════════════════
#  HUD Drawing
# ══════════════════════════════════════════════════════════

def draw_bar(frame, label: str, value: float, max_val: float,
             x: int, y: int, w: int, color: tuple) -> None:
    filled = int(min(value / max_val, 1.0) * w) if max_val > 0 else 0
    cv2.rectangle(frame, (x, y), (x + w, y + 13), (45, 45, 45), -1)
    if filled > 0:
        cv2.rectangle(frame, (x, y), (x + filled, y + 13), color, -1)
    cv2.putText(frame, f"{label}: {value:.2f}", (x, y - 4),
                cv2.FONT_HERSHEY_SIMPLEX, 0.43, (210, 210, 210), 1)


def draw_risk_gauge(frame, score: int, x: int, y: int, w: int) -> None:
    """Colour-coded risk bar: green → yellow → red."""
    ratio = score / 100.0
    if ratio < 0.4:
        col = (0, int(200 * (1 - ratio / 0.4) + 200 * ratio / 0.4), 0)
        col = (0, 200, 0)
    elif ratio < 0.7:
        t   = (ratio - 0.4) / 0.3
        col = (0, int(200 * (1 - t)), int(200 * t))
        col = (0, int(200 * (1 - t)), int(220 * t))
    else:
        col = (0, 30, 220)

    filled = int(ratio * w)
    cv2.rectangle(frame, (x, y), (x + w, y + 16), (45, 45, 45), -1)
    if filled > 0:
        cv2.rectangle(frame, (x, y), (x + filled, y + 16), col, -1)
    label = f"RISK: {score}/100"
    cv2.putText(frame, label, (x, y - 4),
                cv2.FONT_HERSHEY_SIMPLEX, 0.45, (210, 210, 210), 1)


def overlay_dashboard(frame, stats: dict) -> None:
    fh, fw = frame.shape[:2]
    panel_w = 235

    bg = frame.copy()
    cv2.rectangle(bg, (0, 0), (panel_w, fh), (15, 15, 15), -1)
    cv2.addWeighted(bg, 0.62, frame, 0.38, 0, frame)

    # Title
    cv2.putText(frame, "DRIVER MONITOR", (8, 24),
                cv2.FONT_HERSHEY_SIMPLEX, 0.54, (0, 200, 255), 2)
    cv2.line(frame, (8, 30), (panel_w - 8, 30), (0, 200, 255), 1)

    ear_thresh = stats.get("ear_thresh", 0.2)
    ear_col  = (0, 210, 0)   if stats["ear"] > ear_thresh      else (0, 50, 230)
    mar_col  = (0, 210, 255) if stats["mar"] < MAR_THRESHOLD   else (0, 150, 255)
    perc_col = (0, 210, 0)   if stats["perclos"] < PERCLOS_ALERT else (0, 50, 230)
    blnk_col = (0, 210, 0)   if stats["blink_rate"] >= LOW_BLINK_RATE else (0, 150, 255)

    draw_bar(frame, "EAR",        stats["ear"],        0.45, 8,  50, 200, ear_col)
    draw_bar(frame, "MAR",        stats["mar"],        1.20, 8,  82, 200, mar_col)
    draw_bar(frame, "PERCLOS",    stats["perclos"],    0.50, 8, 114, 200, perc_col)
    draw_bar(frame, "BLINK/min",  stats["blink_rate"], 30,   8, 146, 200, blnk_col)
    draw_risk_gauge(frame,        stats["risk"],             8, 178, 200)

    cv2.line(frame, (8, 202), (panel_w - 8, 202), (60, 60, 60), 1)

    elapsed_str = time.strftime("%M:%S", time.gmtime(stats["elapsed"]))
    rows = [
        ("Session",   elapsed_str),
        ("Yawns",     str(stats["yawns"])),
        ("Yawn/60s",  str(stats["yawns_recent"])),
        ("Episodes",  str(stats["episodes"])),
        ("Blinks",    str(stats["total_blinks"])),
        ("FPS",       f"{stats['fps']:.0f}"),
    ]
    y0 = 218
    for label, val in rows:
        cv2.putText(frame, f"{label:<10}{val}", (8, y0),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.46, (195, 195, 195), 1)
        y0 += 21

    # Status badge
    status = stats["status"]
    badge_col = {
        "ALERT":       (0,   0, 220),
        "YAWN ALERT":  (0,  55, 200),
        "FATIGUED":    (0,  90, 200),
        "YAWNING":     (0, 170, 255),
        "LOW BLINKS":  (0, 130, 210),
        "OK":          (0, 150,   0),
        "CALIBRATING": (0, 220, 220),
        "NO FACE":     (80,  80,  80),
    }.get(status, (100, 100, 100))
    cv2.rectangle(frame, (8, fh - 46), (panel_w - 8, fh - 10), badge_col, -1)
    fs = 0.65 if len(status) <= 8 else 0.50
    cv2.putText(frame, status, (14, fh - 22),
                cv2.FONT_HERSHEY_SIMPLEX, fs, (255, 255, 255), 2)

    # Break reminder banner
    if stats.get("show_break_reminder"):
        bx, by = panel_w + 10, fh - 50
        cv2.rectangle(frame, (bx, by), (fw - 10, fh - 10), (0, 0, 180), -1)
        cv2.putText(frame, "REST RECOMMENDED — pull over safely",
                    (bx + 8, fh - 26),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 2)


def draw_calib_progress(frame, fraction: float) -> None:
    """Calibration progress bar drawn at top-centre of frame."""
    fh, fw = frame.shape[:2]
    bar_x, bar_y, bar_w, bar_h = fw // 4, 12, fw // 2, 18
    cv2.rectangle(frame, (bar_x, bar_y), (bar_x + bar_w, bar_y + bar_h), (50, 50, 50), -1)
    filled = int(fraction * bar_w)
    if filled > 0:
        cv2.rectangle(frame, (bar_x, bar_y), (bar_x + filled, bar_y + bar_h), (0, 220, 220), -1)
    cv2.putText(frame, f"CALIBRATING... {int(fraction * 100)}%",
                (bar_x, bar_y - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 220, 220), 1)


def draw_face_overlays(frame, left_eye, right_eye, mouth_pts) -> None:
    cv2.polylines(frame, [left_eye],  True, (0, 230, 0),   1)
    cv2.polylines(frame, [right_eye], True, (0, 230, 0),   1)
    cv2.polylines(frame, [mouth_pts], True, (0, 200, 255), 1)


# ══════════════════════════════════════════════════════════
#  CSV Logger
# ══════════════════════════════════════════════════════════

class SessionLogger:
    """Append-only CSV event log written to the working directory."""

    def __init__(self, enabled: bool = True):
        self.enabled = enabled
        self.path    = None
        self.file    = None
        self.writer  = None
        if enabled:
            ts        = datetime.now().strftime("%Y%m%d_%H%M%S")
            self.path = f"drowsy_session_{ts}.csv"
            self.file = open(self.path, "w", newline="", encoding="utf-8")
            self.writer = csv.writer(self.file)
            self.writer.writerow([
                "timestamp", "elapsed_s", "ear", "mar", "perclos",
                "blink_rate", "yawns_recent", "episodes", "risk_score", "status"
            ])
            print(f"[LOG] Session log: {self.path}")

    def log(self, elapsed: float, ear: float, mar: float, perclos: float,
            blink_rate: float, yawns_recent: int, episodes: int,
            risk: int, status: str) -> None:
        if not self.enabled or self.writer is None:
            return
        self.writer.writerow([
            datetime.now().strftime("%H:%M:%S.%f")[:-3],
            f"{elapsed:.1f}", f"{ear:.3f}", f"{mar:.3f}", f"{perclos:.3f}",
            f"{blink_rate:.1f}", yawns_recent, episodes, risk, status
        ])

    def close(self) -> None:
        if self.file:
            self.file.flush()
            self.file.close()
            print(f"[LOG] Session saved → {self.path}")


# ══════════════════════════════════════════════════════════
#  Main
# ══════════════════════════════════════════════════════════

def main() -> None:
    # ── Camera setup ────────────────────────────────────
    cap = cv2.VideoCapture(CAM_INDEX)
    if not cap.isOpened():
        print("[ERROR] Cannot open camera.")
        return
    cap.set(cv2.CAP_PROP_FRAME_WIDTH,  CAM_WIDTH)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, CAM_HEIGHT)

    # ── MediaPipe ───────────────────────────────────────
    mp_face_mesh = mp.solutions.face_mesh
    face_mesh = mp_face_mesh.FaceMesh(
        max_num_faces=1,
        refine_landmarks=True,
        min_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    )

    # ── Logger ──────────────────────────────────────────
    logger = SessionLogger(enabled=LOG_TO_CSV)

    # ── Rolling buffers ─────────────────────────────────
    ear_buffer     = deque(maxlen=EAR_SMOOTH_LEN)
    mar_buffer     = deque(maxlen=MAR_SMOOTH_LEN)
    perclos_deque  = deque()    # (timestamp, is_closed)
    blink_deque    = deque()    # timestamps of blink completions (rolling 60 s)

    # ── Calibration state ───────────────────────────────
    calib_values   = []
    calib_start    = time.time()
    calibrated     = False
    EAR_THRESHOLD  = None       # set after calibration

    # ── Baselines (set at calibration end) ──────────────
    baseline_nose_y = None
    baseline_chin_y = None

    # ── Drowsiness / episode state ──────────────────────
    drowsy_start_t       = None
    in_drowsy_episode    = False
    drowsy_episode_count = 0
    microsleep_durations = []       # list of seconds per episode
    episode_start_t      = None

    # ── Blink state ─────────────────────────────────────
    eye_closed_start = None         # when this closure began
    total_blinks     = 0

    # ── Yawn state ──────────────────────────────────────
    yawn_count       = 0
    yawn_timestamps  = deque()      # rolling 60 s
    prev_mar_state   = False

    # ── Display state ───────────────────────────────────
    ear_val      = 0.0
    mar_val      = 0.0
    perclos      = 0.0
    blink_rate   = 15.0             # sensible starting value
    yawns_recent = 0

    # ── Summary stats ───────────────────────────────────
    session_start    = time.time()
    perclos_samples  = []           # for accurate session-average PERCLOS
    log_interval     = 1.0          # write CSV row once per second
    last_log_t       = 0.0

    print(f"[INFO] Keep eyes open and face the camera — "
          f"calibrating for {CALIBRATION_DURATION} s.")

    try:
        while cap.isOpened():
            now = time.time()
            ok, frame = cap.read()
            if not ok:
                break

            if CAM_FLIP:
                frame = cv2.flip(frame, 1)

            fh, fw = frame.shape[:2]
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            res = face_mesh.process(rgb)

            status           = "OK"
            face_present     = bool(res.multi_face_landmarks)

            # ── Face absent: hold last readings, clear drowsy timer ──
            if not face_present:
                # Drowsy timer must not continue without face confirmation
                drowsy_start_t    = None
                in_drowsy_episode = False
                eye_closed_start  = None
                status            = "NO FACE"
                # Still prune time-based deques
                while yawn_timestamps and (now - yawn_timestamps[0]) > YAWN_BURST_WINDOW:
                    yawn_timestamps.popleft()
                while blink_deque and (now - blink_deque[0]) > BLINK_WINDOW_S:
                    blink_deque.popleft()
                yawns_recent = len(yawn_timestamps)
                cv2.putText(frame, "No face detected",
                            (fw // 2 - 140, fh // 2),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 140, 255), 2)

            else:
                lm = np.array(
                    [[int(p.x * fw), int(p.y * fh)]
                     for p in res.multi_face_landmarks[0].landmark]
                )

                left_eye  = lm[LEFT_EYE]
                right_eye = lm[RIGHT_EYE]
                mouth_pts = lm[MOUTH]
                nose      = lm[NOSE_TIP]
                chin      = lm[CHIN]

                raw_ear = (calculate_EAR(left_eye) + calculate_EAR(right_eye)) / 2.0
                raw_mar = calculate_MAR(mouth_pts)

                # ── CALIBRATION ───────────────────────────────────────
                if not calibrated:
                    elapsed_c = now - calib_start
                    progress  = min(elapsed_c / CALIBRATION_DURATION, 1.0)

                    if elapsed_c < CALIBRATION_DURATION:
                        calib_values.append(raw_ear)
                        status = "CALIBRATING"
                        draw_calib_progress(frame, progress)
                    else:
                        # Guard against empty list (face was never detected)
                        if len(calib_values) < 5:
                            # Restart calibration
                            calib_values = []
                            calib_start  = now
                            print("[WARN] Not enough calibration data — restarting.")
                        else:
                            baseline_ear    = float(np.mean(calib_values))
                            EAR_THRESHOLD   = max(baseline_ear * EAR_CALIBRATION_FACTOR,
                                                  0.12)   # hard floor
                            baseline_nose_y = float(nose[1])
                            baseline_chin_y = float(chin[1])
                            calibrated      = True
                            print(f"[INFO] Calibration complete. "
                                  f"EAR baseline={baseline_ear:.3f}  "
                                  f"threshold={EAR_THRESHOLD:.3f}")

                    fps = 1.0 / max(now - time.time() + 1e-6, 1e-6)
                    fps = cap.get(cv2.CAP_PROP_FPS) or 30
                    overlay_dashboard(frame, {
                        "ear": raw_ear, "mar": raw_mar, "perclos": 0.0,
                        "blink_rate": 15.0, "risk": 0,
                        "yawns": 0, "yawns_recent": 0, "episodes": 0,
                        "total_blinks": 0,
                        "elapsed": now - session_start,
                        "status": status, "fps": fps, "ear_thresh": 0.2,
                        "show_break_reminder": False,
                    })
                    cv2.imshow("Advanced Driver Monitor", frame)
                    if cv2.waitKey(1) & 0xFF == ord('q'):
                        break
                    continue

                # ── SMOOTHING ─────────────────────────────────────────
                ear_buffer.append(raw_ear)
                mar_buffer.append(raw_mar)
                ear_val = float(np.mean(ear_buffer))
                mar_val = float(np.mean(mar_buffer))

                is_closed = ear_val < EAR_THRESHOLD

                # ── BLINK DETECTION ───────────────────────────────────
                # A blink = eye closes then reopens within BLINK_REOPEN_MAX_S
                if is_closed:
                    if eye_closed_start is None:
                        eye_closed_start = now   # leading edge
                else:
                    if eye_closed_start is not None:
                        duration = now - eye_closed_start
                        if duration <= BLINK_REOPEN_MAX_S:
                            # Genuine blink (not a drowsy closure)
                            total_blinks += 1
                            blink_deque.append(now)
                        eye_closed_start = None  # trailing edge — reset regardless

                # Prune blink window
                while blink_deque and (now - blink_deque[0]) > BLINK_WINDOW_S:
                    blink_deque.popleft()
                blink_rate = len(blink_deque) * (60.0 / BLINK_WINDOW_S)

                # ── PERCLOS ───────────────────────────────────────────
                perclos_deque.append((now, is_closed))
                while perclos_deque and (now - perclos_deque[0][0]) > PERCLOS_WINDOW_S:
                    perclos_deque.popleft()
                if perclos_deque:
                    perclos = sum(1 for _, c in perclos_deque if c) / len(perclos_deque)
                perclos_samples.append(perclos)

                # ── DROWSINESS DETECTION ──────────────────────────────
                if is_closed:
                    if drowsy_start_t is None:
                        drowsy_start_t  = now
                        episode_start_t = now
                    elif now - drowsy_start_t > DROWSY_TIME_THRESHOLD:
                        status = "ALERT"
                        if not in_drowsy_episode:
                            drowsy_episode_count += 1
                            in_drowsy_episode = True
                        # Red frame tint
                        overlay = frame.copy()
                        cv2.rectangle(overlay, (0, 0), (fw, fh), (0, 0, 140), -1)
                        cv2.addWeighted(overlay, 0.20, frame, 0.80, 0, frame)
                        cv2.putText(frame, "!  DROWSY  !",
                                    (fw // 2 - 155, fh // 2),
                                    cv2.FONT_HERSHEY_DUPLEX, 1.5, (0, 0, 255), 3)
                        play_drowsy_alert()
                else:
                    if in_drowsy_episode and episode_start_t is not None:
                        microsleep_durations.append(now - episode_start_t)
                    drowsy_start_t    = None
                    in_drowsy_episode = False
                    episode_start_t   = None

                # PERCLOS fatigue flag
                if perclos >= PERCLOS_ALERT and status == "OK":
                    status = "FATIGUED"

                # Low blink rate flag
                if blink_rate < LOW_BLINK_RATE and status == "OK":
                    status = "LOW BLINKS"

                # ── YAWN DETECTION ────────────────────────────────────
                mouth_open = mar_val > MAR_THRESHOLD
                if mouth_open and not prev_mar_state:
                    yawn_count += 1
                    yawn_timestamps.append(now)

                while yawn_timestamps and (now - yawn_timestamps[0]) > YAWN_BURST_WINDOW:
                    yawn_timestamps.popleft()
                yawns_recent = len(yawn_timestamps)

                if yawns_recent >= YAWN_BURST_COUNT:
                    if status in ("OK", "YAWNING", "LOW BLINKS", "FATIGUED"):
                        status = "YAWN ALERT"
                    cv2.putText(frame,
                                f"TAKE A BREAK!  {yawns_recent} yawns / 60 s",
                                (fw // 2 - 225, fh // 2 + 62),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.80, (0, 60, 255), 2)
                    play_yawn_alert()

                prev_mar_state = mouth_open
                if mouth_open and status == "OK":
                    status = "YAWNING"

                # ── HEAD MOVEMENT ─────────────────────────────────────
                # Drift correction: slowly nudge baseline when driver is alert
                if status == "OK" and baseline_nose_y is not None:
                    baseline_nose_y += HEAD_DRIFT_ALPHA * (float(nose[1]) - baseline_nose_y)
                    baseline_chin_y += HEAD_DRIFT_ALPHA * (float(chin[1]) - baseline_chin_y)

                if baseline_nose_y is not None:
                    nose_dy = float(nose[1]) - baseline_nose_y
                    chin_dy = float(chin[1]) - baseline_chin_y

                    if nose_dy > HEAD_DROP_THRESHOLD:
                        cv2.putText(frame, "v  HEAD DROOPING",
                                    (fw // 2 - 145, fh - 62),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.82, (0, 40, 255), 2)
                        if status == "OK":
                            status = "ALERT"
                        play_drowsy_alert()

                    if chin_dy < -HEAD_NOD_THRESHOLD:
                        cv2.putText(frame, "^  HEAD NODDING",
                                    (fw // 2 - 135, fh - 62),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.82, (0, 100, 255), 2)
                        if status == "OK":
                            status = "ALERT"

                draw_face_overlays(frame, left_eye, right_eye, mouth_pts)

            # ── RISK SCORE ────────────────────────────────────────────
            r_score = risk_score(perclos, blink_rate, yawns_recent,
                                 drowsy_episode_count)

            # ── BREAK REMINDER ────────────────────────────────────────
            show_break = (drowsy_episode_count >= BREAK_REMINDER_EPISODES or
                          r_score >= 70)

            # ── CSV LOG (once per second) ─────────────────────────────
            if calibrated and now - last_log_t >= log_interval:
                logger.log(now - session_start, ear_val, mar_val, perclos,
                           blink_rate, yawns_recent, drowsy_episode_count,
                           r_score, status)
                last_log_t = now

            # ── DASHBOARD ─────────────────────────────────────────────
            fps = cap.get(cv2.CAP_PROP_FPS) or 30
            # Use actual measured FPS for better accuracy
            overlay_dashboard(frame, {
                "ear":               ear_val,
                "mar":               mar_val,
                "perclos":           perclos,
                "blink_rate":        blink_rate,
                "risk":              r_score,
                "yawns":             yawn_count,
                "yawns_recent":      yawns_recent,
                "episodes":          drowsy_episode_count,
                "total_blinks":      total_blinks,
                "elapsed":           now - session_start,
                "status":            status,
                "fps":               fps,
                "ear_thresh":        EAR_THRESHOLD or 0.2,
                "show_break_reminder": show_break,
            })

            cv2.imshow("Advanced Driver Monitor", frame)
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break

    except KeyboardInterrupt:
        pass

    finally:
        cap.release()
        cv2.destroyAllWindows()
        face_mesh.close()
        logger.close()
        if _pygame_ok:
            pygame.mixer.quit()

        elapsed = time.time() - session_start
        avg_perclos = float(np.mean(perclos_samples)) if perclos_samples else 0.0
        avg_ms = (float(np.mean(microsleep_durations))
                  if microsleep_durations else 0.0)

        print("\n╔══════════════════════════════════════╗")
        print("║          SESSION SUMMARY             ║")
        print("╠══════════════════════════════════════╣")
        print(f"║  Duration          {time.strftime('%M:%S', time.gmtime(elapsed)):<18}║")
        print(f"║  Drowsy episodes   {drowsy_episode_count:<18}║")
        print(f"║  Avg microsleep    {avg_ms:.1f} s{'':<13}║")
        print(f"║  Total yawns       {yawn_count:<18}║")
        print(f"║  Total blinks      {total_blinks:<18}║")
        print(f"║  Avg PERCLOS       {avg_perclos:.1%}{'':<14}║")
        print(f"║  Final risk score  {risk_score(avg_perclos, blink_rate, yawns_recent, drowsy_episode_count)}/100{'':<13}║")
        print("╚══════════════════════════════════════╝\n")


if __name__ == "__main__":
    main()