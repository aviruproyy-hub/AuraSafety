const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Get the current user's profile
router.get('/profile', async (req, res) => {
    try {
        // req.user is set by the auth middleware
        const userId = req.user.id;

        // Find or create user record based on Supabase UUID
        let user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                emergencyContacts: {
                    orderBy: { priority: 'asc' }
                }
            }
        });

        if (!user) {
            // Auto-create profile on first login
            user = await prisma.user.create({
                data: {
                    id: userId,
                    email: req.user.email,
                },
                include: { emergencyContacts: true }
            });
        }

        res.json(user);
    } catch (err) {
        console.error('[Users] Error fetching profile:', err);
        res.status(500).json({ error: 'Failed to fetch user profile' });
    }
});

// Update the current user's profile
router.put('/profile', async (req, res) => {
    try {
        const userId = req.user.id;
        const {
            name, phone, bloodGroup, allergies, conditions,
            organDonor, vehicleMake, vehicleModel, vehicleColor,
            vehicleReg, insuranceInfo
        } = req.body;

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                name,
                phone,
                bloodGroup,
                allergies,
                conditions,
                organDonor,
                vehicleMake,
                vehicleModel,
                vehicleColor,
                vehicleReg,
                insuranceInfo
            }
        });

        res.json(updatedUser);
    } catch (err) {
        console.error('[Users] Error updating profile:', err);
        res.status(500).json({ error: 'Failed to update user profile' });
    }
});

module.exports = router;
