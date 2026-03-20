import { io } from 'socket.io-client';

// Use window.location.hostname to automatically connect to the backend on the same IP (useful for mobile testing)
const SOCKET_URL = import.meta.env.VITE_SERVER_URL || `http://${window.location.hostname}:5000`;

class SocketService {
    constructor() {
        this.socket = null;
        this.tripId = null;
    }

    connect(token) {
        if (this.socket) return;

        this.socket = io(SOCKET_URL, {
            auth: { token }
        });

        this.socket.on('connect', () => {
            console.log('[Socket] Connected to server');
        });

        this.socket.on('disconnect', () => {
            console.log('[Socket] Disconnected from server');
        });
    }

    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
    }

    joinTrip(tripId) {
        if (!this.socket) return;
        this.tripId = tripId;
        this.socket.emit('trip:join', tripId);
    }

    sendLocation(lat, lng, speed, heading) {
        if (!this.socket || !this.tripId) return;
        this.socket.emit('trip:location', { tripId: this.tripId, lat, lng, speed, heading });
    }

    reportCrash(crashData) {
        if (!this.socket) return;
        this.socket.emit('crash:detected', { ...crashData, tripId: this.tripId });
    }

    executeCrashAlert() {
        if (!this.socket) return;
        this.socket.emit('crash:confirmed', { tripId: this.tripId });
    }

    cancelCrashAlert() {
        if (!this.socket) return;
        this.socket.emit('crash:cancelled', { tripId: this.tripId });
    }
}

export const socketService = new SocketService();
