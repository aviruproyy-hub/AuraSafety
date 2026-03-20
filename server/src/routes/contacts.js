const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Get all emergency contacts
router.get('/', async (req, res) => {
    try {
        const contacts = await prisma.emergencyContact.findMany({
            where: { userId: req.user.id },
            orderBy: { priority: 'asc' }
        });
        res.json(contacts);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch contacts' });
    }
});

// Add a new emergency contact
router.post('/', async (req, res) => {
    try {
        const { name, phone } = req.body;

        // Find current highest priority to append
        const currentContacts = await prisma.emergencyContact.findMany({
            where: { userId: req.user.id }
        });

        const nextPriority = currentContacts.length + 1;

        const contact = await prisma.emergencyContact.create({
            data: {
                userId: req.user.id,
                name,
                phone,
                priority: nextPriority
            }
        });
        res.status(201).json(contact);
    } catch (err) {
        res.status(500).json({ error: 'Failed to add contact' });
    }
});

// Delete a contact
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;

        // Ensure the contact belongs to this user
        const contact = await prisma.emergencyContact.findUnique({ where: { id } });
        if (!contact || contact.userId !== req.user.id) {
            return res.status(404).json({ error: 'Contact not found' });
        }

        await prisma.emergencyContact.delete({
            where: { id }
        });

        res.json({ success: true, message: 'Contact deleted' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete contact' });
    }
});

module.exports = router;
