const supabase = require("../config/supabaseClient");
const { query } = require('./query.services');

exports.calculateCost = async (service, size, addons) => {
    // find addon Costs
    const selectedAddonsCost = await query(
        supabase
            .from('addon')
            .select('*, addon_pricing!inner(*)')
            .eq('addon_pricing.car_size', size)
            .in('addon_name', addons)
    );

    let totalPrice = 0;
    let totalDuration = 0;

    selectedAddonsCost.map(addonOptions => {
        const addonCost = addonOptions.addon_pricing[0];

        totalPrice += addonCost.price;
        totalDuration += addonCost.duration_minutes;
    })
    
    const selectedServiceCost = await query(
        supabase
            .from('service')
            .select('*, service_pricing!inner(*)')
            .eq('service_name', service)
            .eq('service_pricing.car_size', size)
            .single()
    );
    const serviceRequest = selectedServiceCost.service_pricing[0];

    if(!selectedServiceCost || !serviceRequest) {
        throw Error('no pricing found for that service and size');
    }

    totalPrice += serviceRequest.price;
    totalDuration += serviceRequest.duration_minutes;

    return { totalPrice, totalDuration };
}