require("../config/dotenv");

exports.validateTurnstile = async (req, res, next) => {
    try {
        const token = req.headers['turnstile-token'];

        if(!token) {
            return res.status(400).json({
                error: 'Turnstile token is required'
            });
        }

		const response = await fetch(
			"https://challenges.cloudflare.com/turnstile/v0/siteverify",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					secret: process.env.TURNSTILE_SECRET_KEY,
					response: token,
				}),
			},
		);

        if(!response.ok) throw new Error(`Cloudflare returned HTTP ${response.status}`);
        
		const result = await response.json();

        if(!result.success) {
            return res.status(403).json({
                error: 'Turnstile verification failed'
            });
        }

		next();
	} catch (error) {
		return res.status(500).json({
            error: "Internal server error",
        })
	}
}