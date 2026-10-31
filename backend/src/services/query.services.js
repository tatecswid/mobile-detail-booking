const query = async ( promise ) => {
    const { data, error } = await promise;
    if(error) throw error;

    return data;
}

module.exports = { query };