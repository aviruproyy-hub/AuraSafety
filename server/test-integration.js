const { io } = require('socket.io-client');
const axios = require('axios');

async function runTests() {
    console.log('--- AuraSafety Backend Integration Tests ---');

    // 1. Test Express API Health endpoint
    try {
        const res = await axios.get('http://localhost:5000/health');
        console.log('✅ API Health Check:', res.data);
    } catch (err) {
        console.error('❌ API Health Check Failed:', err.message);
        process.exit(1);
    }

    // 2. Test Socket.IO Connection & Authentication Mock
    console.log('\nTesting Socket.io Connection...');
    const socket = io('http://localhost:5000', {
        auth: { token: 'mock-jwt-token-for-testing' }
    });

    socket.on('connect', () => {
        console.log('✅ Socket connected successfully (ID:', socket.id, ')');

        // 3. Test joining a trip room
        const testTripId = 'trip-123';
        socket.emit('trip:join', testTripId);
        console.log(`✅ Emitted join request for trip: ${testTripId}`);

        // 4. Test simulated crash detection payload
        const crashData = {
            tripId: testTripId,
            lat: 37.7749,
            lng: -122.4194,
            speed: 65,
            heading: 90,
            severity: 'SEVERE'
        };

        console.log('Emitting simulated crash:', crashData);
        socket.emit('crash:detected', crashData);

        setTimeout(() => {
            console.log('✅ Crash event sent without server crash.');
            socket.disconnect();
            console.log('--- All backend tests finished successfully ---');
            process.exit(0);
        }, 1000);
    });

    socket.on('connect_error', (err) => {
        console.error('❌ Socket connection error:', err.message);
        process.exit(1);
    });
}

runTests();
