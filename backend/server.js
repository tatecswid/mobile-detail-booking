require("./src/config/dotenv");

const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

//const adminRoutes = require('./routes/adminRoutes');
const surveyRoutes = require('./src/routes/survey.routes');
const stripeRoutes = require('./src/routes/stripe-webhook.routes');

const app = express();

app.use(
    rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 100,
        message: 'Too many requests from this IP, please try again later'
    })
);

app.use(
    cors({
        origin: process.env.FRONTEND_URL,
        credentials: true,
    })
);

app.use(
    helmet()
);

app.use('/stripe', stripeRoutes);

app.use(express.json());

//app.use('/admin', adminRoutes);
app.use('/survey', surveyRoutes);

app.listen(process.env.PORT, () => {
    console.log(`Server running on port ${process.env.PORT}`);
})