const axios = require('axios');

/**
 * Use OpenStreetMap Nominatim for Reverse Geocoding (Free, no API key required)
 */
async function getAddressFromCoords(lat, lng) {
    try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
        const response = await axios.get(url, {
            headers: {
                'User-Agent': 'AuraSafety/1.0 (Emergency Alert System)'
            }
        });

        if (response.data && response.data.display_name) {
            return response.data.display_name;
        }
        return null;
    } catch (error) {
        console.error('[Geocoding] Nominatim lookup failed:', error.message);
        return null;
    }
}

/**
 * Use Google Places API (if key available) to find nearest emergency services
 * @param {string} type - 'hospital' or 'police'
 */
async function findNearestEmergencyService(lat, lng, type = 'hospital') {
    if (!process.env.GOOGLE_MAPS_API_KEY) {
        return null;
    }

    try {
        const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${lat},${lng}&rankby=distance&type=${type}&key=${process.env.GOOGLE_MAPS_API_KEY}`;
        const response = await axios.get(url);

        if (response.data && response.data.results && response.data.results.length > 0) {
            const nearest = response.data.results[0];
            return {
                name: nearest.name,
                address: nearest.vicinity,
                location: nearest.geometry.location
            };
        }
        return null;
    } catch (error) {
        console.error(`[GooglePlaces] Nearest ${type} lookup failed:`, error.message);
        return null;
    }
}

module.exports = { getAddressFromCoords, findNearestEmergencyService };
