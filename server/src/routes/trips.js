const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Start a new trip
router.post('/start', async (req, res) => {
    try {
        const trip = await prisma.trip.create({
            data: {
                userId: req.user.id,
                startTime: new Date(),
                routeGps: []
            }
        });
        res.status(201).json(trip);
    } catch (err) {
        res.status(500).json({ error: 'Failed to start trip' });
    }
});

// End a trip and save final distance/route
router.post('/:id/end', async (req, res) => {
    try {
        const { id } = req.params;
        const { routeGps, distance } = req.body;

        // Ensure trip belongs to user
        const trip = await prisma.trip.findUnique({ where: { id } });
        if (!trip || trip.userId !== req.user.id) {
            return res.status(404).json({ error: 'Trip not found' });
        }

        const updatedTrip = await prisma.trip.update({
            where: { id },
            data: {
                endTime: new Date(),
                routeGps: routeGps || trip.routeGps,
                distance: distance || trip.distance
            }
        });

        res.json(updatedTrip);
    } catch (err) {
        res.status(500).json({ error: 'Failed to end trip' });
    }
});

// Get trip history for the current user
router.get('/', async (req, res) => {
    try {
        const trips = await prisma.trip.findMany({
            where: { userId: req.user.id },
            orderBy: { startTime: 'desc' },
            take: 20 // Paginate in a real app
        });
        res.json(trips);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch trips' });
    }
});

module.exports = router;
