const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

module.exports = (io) => {
    io.on('connection', (socket) => {
        console.log(`[Socket] Client connected: ${socket.id}`);

        // --- Active Trip Tracking ---
        // Client emits GPS coords periodically during a trip
        socket.on('trip:location', async (data) => {
            // data: { tripId, userId, lat, lng, timestamp }
            console.log(`[Trip] Location update for trip ${data.tripId}`);
            // In a real app, you might buffer these and batch write to DB
            // or save them to Redis, but for now we'll just log.
            socket.to(data.tripId).emit('trip:location_updated', data);
        });

        // --- Crash Detection Pipeline ---
        // 1. Client detects crash, emits "crash:detected"
        socket.on('crash:detected', (data) => {
            // data: { userId, tripId, lat, lng, severity, peakG }
            console.log(`[Crash] ⚠️ Warning: Possible crash detected for user ${data.userId}`);
            // Server acknowledges and could prepare alerts/notifications
        });

        // 2. Countdown expires uncancelled, client confirms crash
        socket.on('crash:confirmed', async (data) => {
            console.log(`[Crash] 🚨 CONFIRMED CRASH for user ${data.userId}`);

            try {
                // Save to Database
                const crash = await prisma.crashEvent.create({
                    data: {
                        userId: data.userId,
                        tripId: data.tripId || null,
                        lat: data.lat,
                        lng: data.lng,
                        address: data.address || 'Unknown Location',
                        severity: data.severity,
                        peakG: data.peakG,
                        sensorData: data.sensorData || {},
                        alertStatus: 'PENDING'
                    }
                });

                // Emit to any connected dashboard clients (family/fleet managers)
                io.emit('alert:new_crash', crash);

                // TODO: Import and call emergency alert pipeline service
                // e.g. require('../services/emergency').triggerEmergencyAlerts(crash);

            } catch (err) {
                console.error('[Crash] Error saving crash event:', err);
            }
        });

        // 3. User cancels the countdown
        socket.on('crash:cancelled', async (data) => {
            console.log(`[Crash] ✅ Crash cancelled by user ${data.userId} (False Alarm)`);
            // We can still log this as a cancelled event for ML training/analytics
        });

        socket.on('disconnect', () => {
            console.log(`[Socket] Client disconnected: ${socket.id}`);
        });
    });
};
