const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Log a new crash event manually via HTTP (Socket.io is primary)
router.post('/log', async (req, res) => {
    try {
        const { tripId, lat, lng, address, severity, peakG, sensorData } = req.body;

        const crash = await prisma.crashEvent.create({
            data: {
                userId: req.user.id,
                tripId: tripId || null,
                lat,
                lng,
                address,
                severity,
                peakG,
                sensorData: sensorData || {},
                alertStatus: 'PENDING'
            }
        });

        res.status(201).json(crash);
    } catch (err) {
        res.status(500).json({ error: 'Failed to log crash event' });
    }
});

// Get user's crash history
router.get('/', async (req, res) => {
    try {
        const crashes = await prisma.crashEvent.findMany({
            where: { userId: req.user.id },
            orderBy: { timestamp: 'desc' },
            include: { alertLogs: true }
        });
        res.json(crashes);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch crash history' });
    }
});

// Cancel a crash (Update status to CANCELLED)
router.put('/:id/cancel', async (req, res) => {
    try {
        const { id } = req.params;

        // Ensure crash belongs to user
        const crash = await prisma.crashEvent.findUnique({ where: { id } });
        if (!crash || crash.userId !== req.user.id) {
            return res.status(404).json({ error: 'Crash event not found' });
        }

        const updatedCrash = await prisma.crashEvent.update({
            where: { id },
            data: { alertStatus: 'CANCELLED' }
        });

        res.json(updatedCrash);
    } catch (err) {
        res.status(500).json({ error: 'Failed to cancel crash' });
    }
});

module.exports = router;
