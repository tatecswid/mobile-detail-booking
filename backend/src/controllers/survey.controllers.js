const supabase = require("../config/supabaseClient");
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { query } = require("../services/query.services");
const availibilityServices = require("../services/availibility.services");
const costServices = require("../services/cost.services");

// sends back all of the availible options of locations and services it offers
exports.getOptions = async (req, res) => {
    try {
        const locationResponse = await query(
            supabase
                .from('location')
                .select('location_name')
        );
        const serviceResponse = await query(
            supabase
                .from('service')
                .select('service_name')
        );

        if(!locationResponse || !serviceResponse) {
            return res.status(500).json({error : 'could not fetch valid options, try again later'});
        }

        const locationOptions = locationResponse.map((item) => item.location_name);
        const serviceOptions = serviceResponse.map((item) => item.service_name);
        
        const options = {
            locations: locationOptions, 
            services: serviceOptions,
        };        

        res.status(200).json(options);

    } catch(err) {
        res.json({error: err.message})
    }
}

// localhost:3000/survey/appropriate-addons?serviceType=${service}
// sends back the appropriate addons of the selected service type
exports.getAppropriateAddons = async (req, res) => {
    try {
        const { serviceType } = req.query;

        console.log(serviceType);

        let availibleAddons;

        if(serviceType == 'Complete Refresh') {
            availibleAddons = await query(
                supabase
                    .from('addon')
                    .select('*addon_name')
            );
        } else {
            const selectedId = await query(
            supabase
                .from('service')
                .select('service_id')
                .eq('service_name', serviceType)
                .single()
            );
            const serviceId = selectedId.service_id;

            availibleAddons = await query(
                supabase
                    .from('addon')
                    .select('addon_name')
                    .eq('service_req', serviceId)
            );
        }

        if(!availibleAddons) {
            return res.status(500).json({error : 'could not fetch valid options, try again later'});
        }

        res.status(200).json(availibleAddons.map(({ addon_name }) => addon_name));

    } catch(err) {
        res.status(500).json({error: err.message});
    }
}

exports.getAppropriateTimes = async (req, res) => {
    try {
        const { location } = req.query;
        const { timeStart, timeEnd } = await availibilityServices.checkLocationValidity(location);
        res.status(200).json({ timeStart, timeEnd });
    } catch(err) {
        res.json({error: err.message});
    }
}

// this is what to call on the frontend: localhost:3000/survey/cost?service=${service}&size=${size}&addons=${addons}
// sends back the duration and the price of the selected service, size, and addons:
exports.getCost = async (req, res) => {
    try {
        const {service, size, addons} = req.query;
        const addonList = [].concat(addons || []);

        if(!service || !size) { return res.status(400).json({error : 'service and size are required'}); }

        const { totalPrice, totalDuration } = await costServices.calculateCost(service, size, addonList);
        res.status(200).json({totalPrice, totalDuration});
    } catch(err) {
        res.json({error: err.message});
    }
}

exports.tryBooking = async (req, res) => {
    try {
        const {
            location,
            arriveTime,
            leaveTime,
            
            firstName,
            lastName,
            email,
            phoneNumber,

            carType,
            carMake,
            carModel,
            carYear,
            licensePlateNumber,

            service,
            addons,
        } = req.body;

        const addonList = [].concat(addons || []);

        const { totalPrice, totalDuration } = await costServices.calculateCost(service, carType, addons);

        console.log("reached 1");

        const canFit = await availibilityServices.checkBookingAvaibility(location, arriveTime, leaveTime, totalDuration);

        console.log("reached 2");

        if(canFit) {
            const paymentIntent = await stripe.paymentIntents.create({
                amount: Math.round(totalPrice * 100),
                currency: "usd",
                metadata: {
                    first_name: firstName,
                    last_name: lastName,
                    email: email,
                    phone_number: phoneNumber,

                    car_size: carType,
                    car_make: carMake,
                    car_model: carModel,
                    car_year: carYear,
                    license_plate: licensePlateNumber,

                    location,

                    service,
                    addons: JSON.stringify(addonList),
                }
            })

            const addPendingRowData = await query(
                supabase
                    .from('pending_booking')
                    .insert({
                        stripe_payment_intent_id: paymentIntent.id,
                        location: location,
                        arrival_time: arriveTime,
                        departure_time: leaveTime,
                        total_duration_minutes: totalDuration,
                        total_price: totalPrice,
                        expires_at: new Date(Date.now() + 5 * 60 * 1000).toTimeString().slice(0,8),
                })
            );

            res.status(201).json({
                clientSecret: paymentIntent.client_secret,
            })
        } 
        else {
            return res.status(409).json({
                error: "SCHEDULING_CONFLICT",
                message: "Unable to fit request into the schedule.",
            })
        }
    }
    catch(err) {
        res.status(500).json({error: err.message});
    }
}

exports.getBookingConfirmation = async (req, res) => {
    try {
        const { paymentID } = req.query;
        if(!paymentID) {
            return res.status(400).json({ error: "payment id required to confirm a booking" });
        }

        const bookingRowResponse = await query(
            supabase
                .from('booking_info')
                .select('*')
                .eq('stripe_payment_intent_id', paymentID)
                .maybeSingle()
        );

        if(bookingRowResponse) {
            return res.status(200).json({status : 'success', message: 'booking has been fully confirmed'});
        } else {
            return res.status(404).json({status : 'failure', message: 'failed to confirm booking'})
        }

    } catch(err) {
        return res.status(500).json({error: err.message});
    }
}

exports.addToWaitlist = async (req, res) => {
    /*const turnstileToken = req.headers['turnstile-token'];
    const turnstileResult = await validateTurnstile(turnstileToken);
    if(!turnstileResult.success) {
        return res.status(403).json({error: 'booking request not authorized'});
    }*/

    const {
        location,
        arriveTime,
        leaveTime,
        
        firstName,
        lastName,
        email,
        phoneNumber,

        carType,
        carMake,
        carModel,
        carYear,
        licensePlateNumber,

        service,
        addons,
    } = req.body;

    try {
        // customer ID:
        const customerContact = await query(
            supabase
                .from('customer_contact')
                .insert({
                    first_name: firstName,
                    last_name: lastName,
                    email: email,
                    phone_number: phoneNumber,
                })
                .select('customer_id')
                .maybeSingle()
        );
        
        const customer_id = customerContact.customer_id;
        console.log(customer_id);

        await availibilityServices.checkLocationValidity(location);

        const matchingLocation = await query(
            supabase
                .from('location')
                .select('location_id')
                .eq('location_name', location)
                .maybeSingle()
        )
        if(!matchingLocation) {
            return res.status(400).json({error: "location couldn't be found"})
        }

        const location_id = matchingLocation.location_id;
        console.log(location_id);
        
        const waitlistRequest = await query(
            supabase.
                from('waitlist_info')
                .insert({
                    customer_id,
                    location_id,
                })
                .select('waitlist_id')
                .maybeSingle()
        )
        if(!waitlistRequest) {
            return res.status(400).json({error: "waitlist request couldn't be made"})
        }

        return res.status(201).json(waitlistRequest.waitlist_id)
    } catch (err) {
        return res.status(500).json({error: err.message});
    }
}