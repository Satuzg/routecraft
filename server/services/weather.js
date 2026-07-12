import axios from 'axios'

function weatherDescription(code) {
    const descriptions = {
        0: 'Ясно',
        1: 'Преимущественно ясно',
        2: 'Переменная облачность',
        3: 'Облачно',
        45: 'Туман',
        48: 'Туман',
        51: 'Небольшая морось',
        53: 'Морось',
        55: 'Сильная морось',
        61: 'Небольшой дождь',
        63: 'Дождь',
        65: 'Сильный дождь',
        71: 'Небольшой снег',
        73: 'Снег',
        75: 'Сильный снег',
        80: 'Ливень',
        81: 'Сильный ливень',
        82: 'Очень сильный ливень',
        95: 'Гроза',
        96: 'Гроза с градом',
        99: 'Сильная гроза с градом',
    }

    return descriptions[code] || 'Неизвестно'
}

export async function getCurrentWeather(latitude, longitude) {
    const response = await axios.get(
        'https://api.open-meteo.com/v1/forecast',
        {
            timeout: 15000,
            params: {
                latitude,
                longitude,
                current:
                    'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m',
                timezone: 'auto',
            },
        },
    )

    const current = response.data.current

    return {
        temperature: Math.round(current.temperature_2m),
        apparentTemperature: Math.round(
            current.apparent_temperature,
        ),
        humidity: Math.round(current.relative_humidity_2m),
        windSpeed: Math.round(current.wind_speed_10m),
        weatherCode: current.weather_code,
        description: weatherDescription(current.weather_code),
    }
}