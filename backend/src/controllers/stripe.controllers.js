require("../config/dotenv");
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
let endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

const { saveBookingIfNeeded } = require('../services/booking.services');

exports.executePaymentWebhook = async (req, res) => {
    let event;

    if(!endpointSecret) { return res.status(500).json({error: "PAYMENT FAILED"}) }
    try {
        const sig = req.headers['stripe-signature'];
        event = stripe.webhooks.constructEvent(
        req.body,
            sig,
            endpointSecret,
        );

        if(event.type === 'payment_intent.succeeded') {
            const paymentIntent = event.data.object;
            const addons = JSON.parse(paymentIntent.metadata.addons);
            const bookingFields = {stripe_payment_id: paymentIntent.id, ...paymentIntent.metadata, addons};

            try {
                const confirmation = await saveBookingIfNeeded(bookingFields);

                if(confirmation.status === "session expired") {
                    const refund = await stripe.refunds.create({
                        payment_intent: paymentIntent.id,
                    });
                    return res.status(401).json({ error: 'session expired, refund has been issued' })
                }
            } catch(err) {
                return res.status(400).json({ error: err.message });
            }
        }
        } catch(err) {
            res.status(500).json({ error: err.message });
        }

    return res.sendStatus(200);
};