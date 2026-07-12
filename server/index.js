import 'dotenv/config'

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

import cors from 'cors'
import express from 'express'

import {
    geocodeCity,
    searchCities,
} from './services/geocoding.js'

import { findPlaces } from './services/places.js'

import {
    buildRouteGeometry,
    optimizePlaces,
} from './services/routing.js'

import { getCurrentWeather } from './services/weather.js'

const app = express()

const port = Number(process.env.PORT) || 3001

const currentFilePath = fileURLToPath(import.meta.url)
const currentDirectory = path.dirname(currentFilePath)

const frontendDirectory = path.resolve(
    currentDirectory,
    '../dist',
)

const frontendIndexFile = path.join(
    frontendDirectory,
    'index.html',
)

/* ==============================
   ОСНОВНЫЕ MIDDLEWARE
================================ */

app.use(
    cors({
        origin: true,
        credentials: false,
    }),
)

app.use(
    express.json({
        limit: '1mb',
    }),
)

/* ==============================
   ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
================================ */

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

function parseMaximumBudget(value) {
    if (
        typeof value === 'number' &&
        Number.isFinite(value)
    ) {
        return value
    }

    const normalizedValue = String(value || '')
        .replace(/\s/g, '')
        .trim()

    if (normalizedValue.includes('+')) {
        const number = Number(
            normalizedValue.replace(/\D/g, ''),
        )

        return number || 10000
    }

    const numbers = normalizedValue
        .split('-')
        .map((item) =>
            Number(item.replace(/\D/g, '')),
        )
        .filter(Number.isFinite)

    return numbers.at(-1) || 5000
}

function calculateSearchRadius(
    availableTimeMinutes,
) {
    if (availableTimeMinutes <= 120) {
        return 2500
    }

    if (availableTimeMinutes <= 240) {
        return 3500
    }

    if (availableTimeMinutes <= 360) {
        return 4500
    }

    return 5000
}

function calculateMaximumPoints(
    availableTimeMinutes,
) {
    if (availableTimeMinutes <= 120) {
        return 2
    }

    if (availableTimeMinutes <= 240) {
        return 4
    }

    if (availableTimeMinutes <= 360) {
        return 5
    }

    return 6
}

function parseStartLocation(startLocation) {
    if (!startLocation) {
        return null
    }

    const latitude = Number(
        startLocation.latitude,
    )

    const longitude = Number(
        startLocation.longitude,
    )

    if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
    ) {
        return null
    }

    if (
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        return null
    }

    return {
        latitude,
        longitude,
    }
}

function createEmptyWeather() {
    return {
        temperature: null,
        apparentTemperature: null,
        humidity: null,
        windSpeed: null,
        description: 'Нет данных',
    }
}

/* ==============================
   ПРОВЕРКА API
================================ */

app.get('/api/health', (request, response) => {
    response.json({
        status: 'ok',
        service: 'RouteCraft API',
        environment:
            process.env.NODE_ENV || 'development',
        timestamp: new Date().toISOString(),
    })
})

/* ==============================
   ПОИСК ГОРОДОВ
================================ */

app.get('/api/cities', async (request, response) => {
    try {
        const query = String(
            request.query.q || '',
        ).trim()

        if (query.length < 2) {
            return response.json([])
        }

        const cities = await searchCities(query)

        return response.json(cities)
    } catch (error) {
        console.error(
            'Ошибка поиска города:',
            error.response?.status,
            error.response?.data || error.message,
        )

        return response.status(500).json({
            message:
                'Не удалось выполнить поиск города',

            details:
                error.response?.data?.message ||
                error.message,
        })
    }
})

/* ==============================
   ПОСТРОЕНИЕ МАРШРУТА
================================ */

app.post(
    '/api/routes/build',
    async (request, response) => {
        try {
            const {
                city,
                interests = [],
                availableTimeMinutes,
                timeHours,
                budget,
                transport = 'walking',
                startLocation,
            } = request.body

            const normalizedCity = String(
                city || '',
            ).trim()

            if (!normalizedCity) {
                return response.status(400).json({
                    message:
                        'Необходимо указать город',
                })
            }

            if (
                !Array.isArray(interests) ||
                interests.length === 0
            ) {
                return response.status(400).json({
                    message:
                        'Необходимо выбрать минимум один интерес',
                })
            }

            const allowedTransportTypes = [
                'walking',
                'public',
                'car',
            ]

            if (
                !allowedTransportTypes.includes(
                    transport,
                )
            ) {
                return response.status(400).json({
                    message:
                        'Указан неизвестный способ передвижения',
                })
            }

            const totalAvailableMinutes =
                Number(availableTimeMinutes) ||
                Number(timeHours || 4) * 60

            if (
                !Number.isFinite(
                    totalAvailableMinutes,
                ) ||
                totalAvailableMinutes <= 0
            ) {
                return response.status(400).json({
                    message:
                        'Некорректное доступное время',
                })
            }

            console.log(
                `Строим маршрут для города: ${normalizedCity}`,
            )

            const selectedCity = await geocodeCity(
                normalizedCity,
            )

            const userStartPoint =
                parseStartLocation(startLocation)

            if (userStartPoint) {
                const distanceToCityKm =
                    calculateDistance(
                        userStartPoint.latitude,
                        userStartPoint.longitude,
                        selectedCity.latitude,
                        selectedCity.longitude,
                    )

                console.log(
                    `Расстояние пользователя до города: ${distanceToCityKm.toFixed(
                        1,
                    )} км`,
                )

                if (distanceToCityKm > 80) {
                    return response.status(400).json({
                        message:
                            'Ваше местоположение находится слишком далеко от выбранного города',

                        details:
                            'Выберите город, в котором вы сейчас находитесь, или отключите геолокацию',
                    })
                }
            }

            const cityCenter = {
                latitude:
                selectedCity.latitude,

                longitude:
                selectedCity.longitude,
            }

            const startPoint =
                userStartPoint || cityCenter

            const placesSearchPoint =
                userStartPoint || cityCenter

            const places = await findPlaces({
                latitude:
                placesSearchPoint.latitude,

                longitude:
                placesSearchPoint.longitude,

                interests,

                radius: calculateSearchRadius(
                    totalAvailableMinutes,
                ),
            })

            if (
                !Array.isArray(places) ||
                places.length === 0
            ) {
                return response.status(404).json({
                    message:
                        'По выбранным параметрам достопримечательности не найдены',

                    details:
                        'Попробуйте выбрать другие интересы или увеличить доступное время',
                })
            }

            const optimizedPlaces =
                optimizePlaces(
                    startPoint,
                    places,
                )

            const maximumBudget =
                parseMaximumBudget(budget)

            const maximumPoints =
                calculateMaximumPoints(
                    totalAvailableMinutes,
                )

            const selectedPlaces = []

            let usedVisitMinutes = 0
            let usedBudget = 0

            for (const place of optimizedPlaces) {
                const nextVisitMinutes =
                    usedVisitMinutes +
                    place.visitDurationMinutes

                const nextBudget =
                    usedBudget +
                    place.estimatedPrice

                const maximumVisitMinutes =
                    totalAvailableMinutes * 0.72

                if (
                    nextVisitMinutes >
                    maximumVisitMinutes
                ) {
                    continue
                }

                if (
                    nextBudget > maximumBudget &&
                    selectedPlaces.length >= 2
                ) {
                    continue
                }

                selectedPlaces.push(place)

                usedVisitMinutes =
                    nextVisitMinutes

                usedBudget = nextBudget

                if (
                    selectedPlaces.length >=
                    maximumPoints
                ) {
                    break
                }
            }

            if (selectedPlaces.length === 0) {
                selectedPlaces.push(
                    ...optimizedPlaces.slice(0, 2),
                )

                usedVisitMinutes =
                    selectedPlaces.reduce(
                        (total, place) =>
                            total +
                            place.visitDurationMinutes,
                        0,
                    )

                usedBudget =
                    selectedPlaces.reduce(
                        (total, place) =>
                            total +
                            place.estimatedPrice,
                        0,
                    )
            }

            let route =
                await buildRouteGeometry({
                    startPoint,
                    places: selectedPlaces,
                    transport,
                })

            while (
                selectedPlaces.length > 2 &&
                usedVisitMinutes +
                route.travelDurationMinutes >
                totalAvailableMinutes
                ) {
                const removedPlace =
                    selectedPlaces.pop()

                usedVisitMinutes -=
                    removedPlace.visitDurationMinutes

                usedBudget -=
                    removedPlace.estimatedPrice

                route =
                    await buildRouteGeometry({
                        startPoint,
                        places: selectedPlaces,
                        transport,
                    })
            }

            let weather = createEmptyWeather()

            try {
                weather =
                    await getCurrentWeather(
                        selectedCity.latitude,
                        selectedCity.longitude,
                    )
            } catch (weatherError) {
                console.error(
                    'Ошибка получения погоды:',
                    weatherError.message,
                )
            }

            return response.json({
                city: {
                    name:
                    selectedCity.name,

                    displayName:
                    selectedCity.displayName,

                    latitude:
                    selectedCity.latitude,

                    longitude:
                    selectedCity.longitude,
                },

                startPoint: {
                    latitude:
                    startPoint.latitude,

                    longitude:
                    startPoint.longitude,

                    source: userStartPoint
                        ? 'geolocation'
                        : 'city-center',
                },

                request: {
                    interests,

                    availableTimeMinutes:
                    totalAvailableMinutes,

                    maximumBudget,

                    transport,
                },

                summary: {
                    totalDistanceKm:
                    route.distanceKm,

                    travelDurationMinutes:
                    route.travelDurationMinutes,

                    visitDurationMinutes:
                    usedVisitMinutes,

                    totalDurationMinutes:
                        route.travelDurationMinutes +
                        usedVisitMinutes,

                    estimatedCost:
                    usedBudget,
                },

                weather,

                points: selectedPlaces.map(
                    (place, index) => ({
                        ...place,
                        order: index + 1,
                    }),
                ),

                routeCoordinates:
                route.coordinates,

                routeSource:
                route.source,
            })
        } catch (error) {
            console.error(
                'Ошибка построения маршрута:',
                error.response?.status,
                error.response?.data ||
                error.message,
            )

            return response.status(500).json({
                message:
                    'Не удалось построить маршрут',

                details:
                    error.response?.data?.remark ||
                    error.response?.data?.message ||
                    error.message,
            })
        }
    },
)

/* ==============================
   PRODUCTION FRONTEND
================================ */

if (
    fs.existsSync(frontendIndexFile)
) {
    app.use(
        express.static(frontendDirectory),
    )

    app.use((request, response, next) => {
        if (
            request.path.startsWith('/api')
        ) {
            next()
            return
        }

        response.sendFile(frontendIndexFile)
    })
} else {
    console.warn(
        'Папка dist не найдена. Выполни npm run build.',
    )
}

/* ==============================
   API 404
================================ */

app.use((request, response) => {
    if (
        request.path.startsWith('/api')
    ) {
        return response.status(404).json({
            message: 'API-метод не найден',
        })
    }

    return response.status(404).send(
        'Frontend не собран. Выполни npm run build.',
    )
})

/* ==============================
   ОБРАБОТКА ОШИБОК
================================ */

app.use(
    (
        error,
        request,
        response,
        next,
    ) => {
        console.error(
            'Непредвиденная ошибка:',
            error,
        )

        if (response.headersSent) {
            next(error)
            return
        }

        response.status(500).json({
            message:
                'Внутренняя ошибка сервера',
        })
    },
)

/* ==============================
   ЗАПУСК СЕРВЕРА
================================ */

app.listen(
    port,
    '0.0.0.0',
    () => {
        console.log(
            `RouteCraft запущен на порту ${port}`,
        )

        console.log(
            `Сайт: http://localhost:${port}`,
        )

        console.log(
            `Проверка API: http://localhost:${port}/api/health`,
        )
    },
)