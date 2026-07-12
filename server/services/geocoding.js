import axios from 'axios'

const nominatim = axios.create({
    baseURL: 'https://nominatim.openstreetmap.org',
    timeout: 15000,
    headers: {
        'User-Agent':
            process.env.OSM_USER_AGENT ||
            'RouteCraftPractice/1.0 student-project',
        'Accept-Language': 'ru',
    },
})

export async function searchCities(query) {
    const normalizedQuery = query?.trim()

    if (!normalizedQuery || normalizedQuery.length < 2) {
        return []
    }

    const response = await nominatim.get('/search', {
        params: {
            q: normalizedQuery,
            format: 'jsonv2',
            addressdetails: 1,
            limit: 7,
            featuretype: 'city',
        },
    })

    return response.data.map((item) => ({
        id: item.place_id,
        name:
            item.address?.city ||
            item.address?.town ||
            item.address?.village ||
            item.address?.municipality ||
            item.name ||
            item.display_name.split(',')[0],
        displayName: item.display_name,
        latitude: Number(item.lat),
        longitude: Number(item.lon),
        type: item.addresstype || item.type,
    }))
}

export async function geocodeCity(city) {
    const results = await searchCities(city)

    if (results.length === 0) {
        throw new Error('Город не найден')
    }

    return results[0]
}