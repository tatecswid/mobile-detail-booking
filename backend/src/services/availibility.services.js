const supabase = require("../config/supabaseClient");
const { query } = require('./query.services');

/** Algorithm that checks if there is enough time in the schedule to book a car into the detail day
 * 
 * @param {string} location
 * @param {date} arriveTime 
 * @param {date} leaveTime
 * @param {number} totalDuration
 * @returns {boolean} 
 */
exports.checkBookingAvaibility = async (location, arriveTime, leaveTime, totalDuration) => {
    const {detailDayID, timeStart} = await exports.checkLocationValidity(location);
    const acceptedBookingRows = await query(
        supabase
            .from('booking_info')
            .select('arrival_time, departure_time, total_duration_minutes')
            .eq('detail_day_id', detailDayID)
    );

    const pendingBookingRows = await query(
        supabase
            .from('pending_booking')
            .select('arrival_time, departure_time, total_duration_minutes')
            .eq('location', location)
    );

    let attemptedBookingRows = [
        ...acceptedBookingRows,
        ...pendingBookingRows,
        {
            arrival_time: arriveTime, 
            departure_time: leaveTime, 
            total_duration_minutes: totalDuration
        }
    ];

    let earliestDeadlinePriorityQueue = [];

    let bookingRowsEarliest = [...attemptedBookingRows].sort((a,b) => 
        a.arrival_time.localeCompare(b.arrival_time) || a.departure_time.localeCompare(b.departure_time) 
    )
    
    let currentTime = timeStart;

    while(bookingRowsEarliest.length > 0 || earliestDeadlinePriorityQueue.length > 0) {
        bookingRowsEarliest = bookingRowsEarliest.filter(bookingRow => {
            if(bookingRow.arrival_time <= currentTime) {
                earliestDeadlinePriorityQueue.push(bookingRow)
                return false;
            }
            return true;
        })

        if(earliestDeadlinePriorityQueue.length == 0) {
            currentTime = bookingRowsEarliest[0].arrival_time;
            continue;
        }

        earliestDeadlinePriorityQueue.sort((a,b) => 
            a.departure_time.localeCompare(b.departure_time) || a.arrival_time.localeCompare(b.arrival_time)
        )

        const job = earliestDeadlinePriorityQueue.shift();
        const finishTime = addMinutes(currentTime, job.total_duration_minutes);

        if(finishTime > job.departure_time) {
            return false;
        }

        currentTime = finishTime;
    }    
    return true;

    function addMinutes(time, mins) {
        const d = new Date(`2000-01-01T${time}`);
        d.setMinutes(d.getMinutes() + mins);
        return d.toTimeString().slice(0, 8);
    }
}

/** Checks if the selected location has a valid detail day coming up
 * 
 * @param {string} locationName 
 * @returns {object} detail day information: the ID, start time, and end time.
 */
exports.checkLocationValidity = async (locationName) => {
    console.log(locationName);

    const locationRow = await query(
        supabase
            .from('location')
            .select('location_id')
            .eq('location_name', locationName)
            .maybeSingle()
    );

    if(!locationRow) throw new Error(`Location "${locationName}" does not exist.`);
    const locationID = locationRow.location_id;

    const nowUtc = new Date();
    const currentDateTime = nowUtc.toLocaleString('sv-SE', { timeZone: "America/Chicago" }).replace(' ', 'T');
    
    const detailDayRow = await query(
        supabase
            .from('detail_day')
            .select('detail_day_id, time_start, time_end')
            .eq('location_id', locationID)
            .gt('date', currentDateTime)
            .order('date', { ascending: true })
            .limit(1)
            .maybeSingle()
    )

    if(!detailDayRow) throw new Error("Next detail date not availible for location yet.");

    return { detailDayID : detailDayRow.detail_day_id, timeStart: detailDayRow.time_start, timeEnd: detailDayRow.time_end };
}