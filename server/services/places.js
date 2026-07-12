import axios from 'axios'

const GEOAPIFY_URL = 'https://api.geoapify.com/v2/places'

const CATEGORY_CONFIG = {
    history: {
        label: 'История',

        categories: [
            'tourism.sights',
            'tourism.sights.archaeological_site',
            'tourism.sights.memorial',
            'tourism.sights.ruines',
            'entertainment.museum',
            'building.historic',
            'memorial',
        ],

        visitDurationMinutes: 60,
        estimatedPrice: 500,
    },

    architecture: {
        label: 'Архитектура',

        categories: [
            'tourism.sights.building',
            'tourism.sights.castle',
            'tourism.sights.city_hall',
            'tourism.sights.fort',
            'tourism.sights.manor',
            'tourism.sights.monastery',
            'tourism.sights.place_of_worship',
            'tourism.sights.tower',
            'religion.place_of_worship',
            'building.historic',
            'building.place_of_worship',
        ],

        visitDurationMinutes: 45,
        estimatedPrice: 300,
    },

    parks: {
        label: 'Парки',

        categories: [
            'leisure.park',
            'leisure.park.garden',
            'leisure.park.nature_reserve',
            'natural.protected_area',
            'natural.forest',
            'national_park',
        ],

        visitDurationMinutes: 50,
        estimatedPrice: 0,
    },

    food: {
        label: 'Еда',

        categories: [
            'catering.restaurant',
            'catering.cafe',
            'catering.fast_food',
            'catering.food_court',
        ],

        visitDurationMinutes: 60,
        estimatedPrice: 1000,
    },

    embankments: {
        label: 'Набережные',

        categories: [
            'man_made.pier',
            'maritime.marina',
            'natural.water',
            'natural.water.river_system',
            'waterway.river_system',
            'leisure.park',
        ],

        visitDurationMinutes: 40,
        estimatedPrice: 0,
    },
}

function toRadians(value) {
    return (value * Math.PI) / 180
}

function calculateDistance(
    latitude1,
    longitude1,
    latitude2,
    longitude2,
) {
    const earthRadiusKm = 6371

    const latitudeDifference = toRadians(
        latitude2 - latitude1,
    )

    const longitudeDifference = toRadians(
        longitude2 - longitude1,
    )

    const a =
        Math.sin(latitudeDifference / 2) ** 2 +
        Math.cos(toRadians(latitude1)) *
        Math.cos(toRadians(latitude2)) *
        Math.sin(longitudeDifference / 2) ** 2

    return (
        earthRadiusKm *
        2 *
        Math.atan2(
            Math.sqrt(a),
            Math.sqrt(1 - a),
        )
    )
}

function getCategoryForPlace(
    placeCategories,
    selectedInterests,
) {
    const categories = Array.isArray(placeCategories)
        ? placeCategories
        : []

    for (const interest of selectedInterests) {
        const config = CATEGORY_CONFIG[interest]

        if (!config) {
            continue
        }

        const hasMatch = config.categories.some(
            (requestedCategory) =>
                categories.some(
                    (placeCategory) =>
                        placeCategory === requestedCategory ||
                        placeCategory.startsWith(
                            `${requestedCategory}.`,
                        ),
                ),
        )

        if (hasMatch) {
            return interest
        }
    }

    return selectedInterests[0]
}

function getPlaceName(properties) {
    return (
        properties.name ||
        properties.name_international?.ru ||
        properties.address_line1 ||
        properties.formatted ||
        'Интересное место'
    )
}

function createDescription(
    properties,
    category,
) {
    if (properties.description) {
        return properties.description
    }

    const parts = [
        CATEGORY_CONFIG[category]?.label,
        properties.address_line2,
    ].filter(Boolean)

    return (
        parts.join('. ') ||
        'Интересное место города'
    )
}

export async function findPlaces({
                                     latitude,
                                     longitude,
                                     interests,
                                     radius = 4000,
                                 }) {
    const apiKey =
        process.env.GEOAPIFY_API_KEY

    if (!apiKey) {
        throw new Error(
            'В файле .env отсутствует GEOAPIFY_API_KEY',
        )
    }

    const safeLatitude = Number(latitude)
    const safeLongitude = Number(longitude)

    if (
        !Number.isFinite(safeLatitude) ||
        !Number.isFinite(safeLongitude)
    ) {
        throw new Error(
            'Некорректные координаты города',
        )
    }

    const selectedInterests =
        Array.isArray(interests) &&
        interests.length > 0
            ? interests.filter(
                (interest) =>
                    CATEGORY_CONFIG[interest],
            )
            : Object.keys(CATEGORY_CONFIG)

    if (selectedInterests.length === 0) {
        throw new Error(
            'Не выбраны корректные категории',
        )
    }

    const categories = [
        ...new Set(
            selectedInterests.flatMap(
                (interest) =>
                    CATEGORY_CONFIG[interest]
                        .categories,
            ),
        ),
    ]

    const safeRadius = Math.min(
        Math.max(
            Number(radius) || 4000,
            1000,
        ),
        10000,
    )

    console.log(
        'Geoapify categories:',
        categories.join(','),
    )

    const response = await axios.get(
        GEOAPIFY_URL,
        {
            timeout: 30000,

            params: {
                categories:
                    categories.join(','),

                filter:
                    `circle:${safeLongitude},${safeLatitude},${safeRadius}`,

                bias:
                    `proximity:${safeLongitude},${safeLatitude}`,

                limit: 100,

                lang: 'ru',

                apiKey,
            },
        },
    )

    const features = Array.isArray(
        response.data?.features,
    )
        ? response.data.features
        : []

    const usedNames = new Set()

    const places = features
        .map((feature, index) => {
            const properties =
                feature.properties || {}

            const coordinates =
                feature.geometry?.coordinates

            if (
                !Array.isArray(coordinates) ||
                coordinates.length < 2
            ) {
                return null
            }

            const placeLongitude =
                Number(coordinates[0])

            const placeLatitude =
                Number(coordinates[1])

            if (
                !Number.isFinite(
                    placeLatitude,
                ) ||
                !Number.isFinite(
                    placeLongitude,
                )
            ) {
                return null
            }

            const category =
                getCategoryForPlace(
                    properties.categories,
                    selectedInterests,
                )

            if (!category) {
                return null
            }

            const name =
                getPlaceName(properties).trim()

            if (!name) {
                return null
            }

            const normalizedName =
                name.toLowerCase()

            if (
                usedNames.has(normalizedName)
            ) {
                return null
            }

            usedNames.add(normalizedName)

            const config =
                CATEGORY_CONFIG[category]

            return {
                id:
                    properties.place_id ||
                    `geoapify-${index}`,

                name,

                description:
                    createDescription(
                        properties,
                        category,
                    ),

                category,

                categoryLabel:
                config.label,

                latitude:
                placeLatitude,

                longitude:
                placeLongitude,

                visitDurationMinutes:
                config.visitDurationMinutes,

                estimatedPrice:
                config.estimatedPrice,

                website:
                    properties.website ||
                    properties.contact?.website ||
                    null,

                address:
                    properties.formatted ||
                    properties.address_line2 ||
                    null,

                distanceFromCenterKm:
                    calculateDistance(
                        safeLatitude,
                        safeLongitude,
                        placeLatitude,
                        placeLongitude,
                    ),

                source: 'geoapify',
            }
        })
        .filter(Boolean)
        .sort(
            (
                firstPlace,
                secondPlace,
            ) =>
                firstPlace
                    .distanceFromCenterKm -
                secondPlace
                    .distanceFromCenterKm,
        )
        .slice(0, 70)

    console.log(
        `Geoapify: найдено мест — ${places.length}`,
    )

    return places
}