const supabase = require("../config/supabaseClient");
const { query } = require('./query.services');
const availibilityServices = require("../services/availibility.services");

/** Checks if detailing is already booked, if not then it books it into the booking_info table.
 * 
 * @param {object} bookingFields: all of the necessary fields needed to complete a booking request
 * @returns {string} booking status
 */
exports.saveBookingIfNeeded = async (bookingFields) => {
    const existing = await query(
        supabase
            .from('booking_info')
            .select('*')
            .eq('stripe_payment_intent_id', bookingFields.stripe_payment_id)
            .maybeSingle()
    );
    if(existing) return { status : "already saved" };

    const pending = await query(
        supabase
            .from('pending_booking')
            .select('*')
            .eq('stripe_payment_intent_id', bookingFields.stripe_payment_id)
            .maybeSingle()
    );
    if(!pending) return { status: "session expired" };

    // insert the pending booking into the booking
    const derivedData = await exports.insertOtherDetailData(bookingFields);
    const acceptedBookingRow = await query(
        supabase
            .from('booking_info')
            .insert({
                arrival_time: pending.arrival_time,
                departure_time: pending.departure_time,
                total_duration_minutes: pending.total_duration_minutes,
                stripe_payment_intent_id: pending.stripe_payment_intent_id,
                total_price: pending.total_price,
                ...derivedData,
            })
            .select()
            .single()
    );

    // delete from pending booking
    await query(
        supabase
            .from('pending_booking')
            .delete()
            .eq('stripe_payment_intent_id', bookingFields.stripe_payment_id)
    );

    // add addons to the booking
    const addonList = [].concat(bookingFields.addons || []);

    if(addonList.length > 0) {
        const addonIDs = await query(
            supabase
                .from('addon')
                .select('addon_id')
                .in('addon_name', addonList)
        );

         const bookingAddons = addonIDs.map(({ addon_id }) => ({
            booking_id: acceptedBookingRow.booking_id,
            addon_id,
        }));

        await query(
            supabase
                .from('booking_addon')
                .insert(bookingAddons)
        );
    }

    return { status: 'booked' };
}

/** Inserts the customer and vehicle 
 * 
 * @param {object} bookingFields all of the necessary fields needed to complete a booking request
 * @returns 
 */
exports.insertOtherDetailData = async (bookingFields) => {
    // customer ID:
    const customerContact = await query(
        supabase
            .from('customer_contact')
            .insert({
                first_name: bookingFields.first_name,
                last_name: bookingFields.last_name,
                email: bookingFields.email,
                phone_number: bookingFields.phone_number,
            })
            .select('customer_id')
            .maybeSingle()
    );
    const customer_id = customerContact.customer_id;

    // getting detail day ID:
    const { detailDayID } = await availibilityServices.checkLocationValidity(bookingFields.location);
    
    // vehicle ID:
    const vehicleInfo = await query(
        supabase
        .from('vehicle')
        .insert({
            license_plate: bookingFields.license_plate,
            car_make: bookingFields.car_make,
            car_model: bookingFields.car_model,
            car_year: Number(bookingFields.car_year),
            car_size: bookingFields.car_size,
        })
        .select('vehicle_id')
        .single()
    );
    const vehicle_id = vehicleInfo.vehicle_id;

    // service ID:
    const selected_service = await query(
            supabase
            .from('service')
            .select('service_id')
            .eq('service_name', bookingFields.service)
            .single()
    );
    const service_id = selected_service.service_id;

    return { 
        customer_id,
        detail_day_id: detailDayID,
        vehicle_id,
        service_id,
    };
}