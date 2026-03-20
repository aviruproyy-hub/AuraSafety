const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
);

// Middleware to validate JWT token from Supabase
const authenticateToken = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    // Token usually comes as: "Bearer <token>"
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Authentication required' });
    }

    // Verify token using Supabase
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
        return res.status(403).json({ error: 'Invalid or expired token' });
    }

    // Attach user object to request and continue
    req.user = user;
    next();
};

module.exports = {
    authenticateToken,
    supabase // export for instances where we might need admin auth checks
};
