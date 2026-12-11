const express = require('express');
const router = express.Router();

const { validateTurnstile } = require("../middlewares/turnstile");

const surveyController = require("../controllers/stripe.controllers");

// sends back all of the availible options of locations and services it offers
router.get('/options', surveyController.getOptions);

// localhost:3000/survey/appropriate-addons?serviceType=${service}
// sends back the appropriate addons of the selected service type
router.get('/appropriate-addons', surveyController.getAppropriateAddons);

router.get('/appropriate-times', surveyController.getAppropriateTimes);

// this is what to call on the frontend: localhost:3000/survey/cost?service=${service}&size=${size}&addons=${addons}
// sends back the duration and the price of the selected service, size, and addons:
router.get('/cost', surveyController.getCost);

router.post('/booking', validateTurnstile, surveyController.tryBooking);

router.get('/booking-confirmation', surveyController.getBookingConfirmation);

router.post('/waitlist-entry', surveyController.addToWaitlist);

module.exports = router;