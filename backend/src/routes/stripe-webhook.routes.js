const express = require('express');
const router = express.Router();
const { executePaymentWebhook } = require('../controllers/stripe.controllers');

router.post('/webhook', express.raw({type: 'application/json'}), executePaymentWebhook);

module.exports = router;