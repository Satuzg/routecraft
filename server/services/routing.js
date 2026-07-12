import axios from 'axios'

function toRadians(value) {
    return (value * Math.PI) / 180
}

export function calculateDistance(
    latitude1,
    longitude1,
    latitude2,
    longitude2,
) {
    const earthRadiusKm = 6371

    const latitudeDifference = toRadians(latitude2 - latitude1)
    const longitudeDifference = toRadians(longitude2 - longitude1)

    const a =
        Math.sin(latitudeDifference / 2) ** 2 +
        Math.cos(toRadians(latitude1)) *
        Math.cos(toRadians(latitude2)) *
        Math.sin(longitudeDifference / 2) ** 2

    return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function optimizePlaces(startPoint, places) {
    const remainingPlaces = [...places]
    const result = []

    let currentPoint = startPoint

    while (remainingPlaces.length > 0) {
        let nearestIndex = 0
        let nearestDistance = Number.POSITIVE_INFINITY

        remainingPlaces.forEach((place, index) => {
            const distance = calculateDistance(
                currentPoint.latitude,
                currentPoint.longitude,
                place.latitude,
                place.longitude,
            )

            if (distance < nearestDistance) {
                nearestDistance = distance
                nearestIndex = index
            }
        })

        const [nearestPlace] = remainingPlaces.splice(nearestIndex, 1)

        result.push(nearestPlace)
        currentPoint = nearestPlace
    }

    return result
}

function calculateEstimatedTravelMinutes(distanceKm, transport) {
    const speedByTransport = {
        walking: 4.5,
        public: 18,
        car: 30,
    }

    const speed = speedByTransport[transport] || speedByTransport.walking

    return Math.round((distanceKm / speed) * 60)
}

function createFallbackRoute(points, transport) {
    let distanceKm = 0

    for (let index = 1; index < points.length; index += 1) {
        const previousPoint = points[index - 1]
        const currentPoint = points[index]

        distanceKm += calculateDistance(
            previousPoint.latitude,
            previousPoint.longitude,
            currentPoint.latitude,
            currentPoint.longitude,
        )
    }

    return {
        coordinates: points.map((point) => [
            point.latitude,
            point.longitude,
        ]),
        distanceKm: Number(distanceKm.toFixed(2)),
        travelDurationMinutes: calculateEstimatedTravelMinutes(
            distanceKm,
            transport,
        ),
        source: 'fallback',
    }
}

export async function buildRouteGeometry({
                                             startPoint,
                                             places,
                                             transport,
                                         }) {
    const allPoints = [startPoint, ...places]

    if (allPoints.length < 2) {
        return createFallbackRoute(allPoints, transport)
    }

    const coordinatesString = allPoints
        .map((point) => `${point.longitude},${point.latitude}`)
        .join(';')

    try {
        const response = await axios.get(
            `https://router.project-osrm.org/route/v1/driving/${coordinatesString}`,
            {
                timeout: 20000,
                params: {
                    overview: 'full',
                    geometries: 'geojson',
                    steps: false,
                },
            },
        )

        const route = response.data.routes?.[0]

        if (!route) {
            return createFallbackRoute(allPoints, transport)
        }

        const distanceKm = route.distance / 1000

        return {
            coordinates: route.geometry.coordinates.map(
                ([longitude, latitude]) => [latitude, longitude],
            ),
            distanceKm: Number(distanceKm.toFixed(2)),
            travelDurationMinutes: calculateEstimatedTravelMinutes(
                distanceKm,
                transport,
            ),
            source: 'osrm',
        }
    } catch (error) {
        console.error('OSRM error:', error.message)

        return createFallbackRoute(allPoints, transport)
    }
}