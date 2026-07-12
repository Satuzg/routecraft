import { useEffect, useMemo, useState } from 'react'
import {
  MapContainer,
  Marker,
  Popup,
  Polyline,
  TileLayer,
  useMap,
} from 'react-leaflet'
import L from 'leaflet'
import {
  Building2,
  Clock3,
  CloudSun,
  Crosshair,
  Landmark,
  LoaderCircle,
  LocateFixed,
  MapPin,
  Route,
  Search,
  TreePine,
  Utensils,
  WalletCards,
  Waves,
} from 'lucide-react'
import './App.css'

const API_URL = import.meta.env.DEV
    ? 'http://localhost:3001/api'
    : '/api'

const interests = [
  {
    id: 'history',
    label: 'История',
    icon: Landmark,
  },
  {
    id: 'architecture',
    label: 'Архитектура',
    icon: Building2,
  },
  {
    id: 'parks',
    label: 'Парки',
    icon: TreePine,
  },
  {
    id: 'food',
    label: 'Еда',
    icon: Utensils,
  },
  {
    id: 'embankments',
    label: 'Набережные',
    icon: Waves,
  },
]

const initialRoute = {
  city: {
    name: 'Казань',
    displayName: 'Казань',
    latitude: 55.7963,
    longitude: 49.111,
  },

  startPoint: null,

  summary: {
    totalDistanceKm: 0,
    travelDurationMinutes: 0,
    visitDurationMinutes: 0,
    totalDurationMinutes: 0,
    estimatedCost: 0,
  },

  weather: {
    temperature: null,
    apparentTemperature: null,
    humidity: null,
    windSpeed: null,
    description: 'Нет данных',
  },

  points: [],
  routeCoordinates: [],
}

function createRouteMarkerIcon(number) {
  return L.divIcon({
    className: 'route-marker',
    html: `
      <div class="route-marker-pin">
        <span>${number}</span>
      </div>
    `,
    iconSize: [40, 46],
    iconAnchor: [20, 46],
    popupAnchor: [0, -42],
  })
}

function createUserMarkerIcon() {
  return L.divIcon({
    className: 'user-location-marker',
    html: `
      <div class="user-location-dot">
        <div class="user-location-center"></div>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -20],
  })
}

function ChangeMapView({
                         center,
                         routeCoordinates,
                         userLocation,
                       }) {
  const map = useMap()

  useEffect(() => {
    if (
        Array.isArray(routeCoordinates) &&
        routeCoordinates.length > 1
    ) {
      const bounds = L.latLngBounds(routeCoordinates)

      map.fitBounds(bounds, {
        padding: [45, 45],
      })

      return
    }

    if (userLocation) {
      map.setView(
          [
            userLocation.latitude,
            userLocation.longitude,
          ],
          15,
      )

      return
    }

    map.setView(center, 13)
  }, [
    center,
    routeCoordinates,
    userLocation,
    map,
  ])

  return null
}

function formatDuration(minutes = 0) {
  const safeMinutes = Number(minutes) || 0

  if (safeMinutes <= 0) {
    return '0 мин'
  }

  const hours = Math.floor(safeMinutes / 60)
  const remainingMinutes = safeMinutes % 60

  if (hours === 0) {
    return `${remainingMinutes} мин`
  }

  if (remainingMinutes === 0) {
    return `${hours} ч`
  }

  return `${hours} ч ${remainingMinutes} мин`
}

function formatPrice(price = 0) {
  const safePrice = Number(price) || 0

  if (safePrice <= 0) {
    return 'Бесплатно'
  }

  return `≈ ${new Intl.NumberFormat('ru-RU').format(
      safePrice,
  )} ₽`
}

function App() {
  const [city, setCity] = useState('Казань')

  const [cityResults, setCityResults] = useState([])
  const [showCityResults, setShowCityResults] =
      useState(false)
  const [isSearchingCity, setIsSearchingCity] =
      useState(false)

  const [time, setTime] = useState('4')
  const [budget, setBudget] =
      useState('1500-2500')
  const [transport, setTransport] =
      useState('walking')

  const [
    selectedInterests,
    setSelectedInterests,
  ] = useState([
    'history',
    'architecture',
  ])

  const [routeData, setRouteData] =
      useState(initialRoute)

  const [userLocation, setUserLocation] =
      useState(null)

  const [
    isGettingLocation,
    setIsGettingLocation,
  ] = useState(false)

  const [locationMessage, setLocationMessage] =
      useState('')

  const [isLoading, setIsLoading] =
      useState(false)

  const [errorMessage, setErrorMessage] =
      useState('')

  useEffect(() => {
    const normalizedCity = city.trim()

    if (normalizedCity.length < 2) {
      setCityResults([])
      setShowCityResults(false)
      return
    }

    const controller = new AbortController()

    const timer = window.setTimeout(async () => {
      try {
        setIsSearchingCity(true)

        const response = await fetch(
            `${API_URL}/cities?q=${encodeURIComponent(
                normalizedCity,
            )}`,
            {
              signal: controller.signal,
            },
        )

        const data = await response.json()

        if (!response.ok) {
          throw new Error(
              data.message ||
              'Не удалось выполнить поиск города',
          )
        }

        setCityResults(
            Array.isArray(data) ? data : [],
        )

        setShowCityResults(true)
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error(
              'Ошибка поиска города:',
              error,
          )

          setCityResults([])
        }
      } finally {
        setIsSearchingCity(false)
      }
    }, 500)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [city])

  const mapCenter = useMemo(() => {
    const latitude = Number(
        routeData.city?.latitude,
    )

    const longitude = Number(
        routeData.city?.longitude,
    )

    if (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude)
    ) {
      return [latitude, longitude]
    }

    return [55.7963, 49.111]
  }, [routeData.city])

  function toggleInterest(id) {
    setSelectedInterests(
        (currentInterests) => {
          if (currentInterests.includes(id)) {
            return currentInterests.filter(
                (interestId) =>
                    interestId !== id,
            )
          }

          return [...currentInterests, id]
        },
    )
  }

  function selectCity(cityResult) {
    setCity(cityResult.name)

    setRouteData((currentRoute) => ({
      ...currentRoute,

      city: {
        name: cityResult.name,
        displayName:
        cityResult.displayName,
        latitude:
        cityResult.latitude,
        longitude:
        cityResult.longitude,
      },

      points: [],
      routeCoordinates: [],
    }))

    setCityResults([])
    setShowCityResults(false)
    setErrorMessage('')
  }

  function getUserLocation() {
    if (!navigator.geolocation) {
      setErrorMessage(
          'Ваш браузер не поддерживает геолокацию',
      )

      return
    }

    setIsGettingLocation(true)
    setErrorMessage('')
    setLocationMessage(
        'Определяем местоположение...',
    )

    navigator.geolocation.getCurrentPosition(
        (position) => {
          const location = {
            latitude:
            position.coords.latitude,

            longitude:
            position.coords.longitude,

            accuracy:
            position.coords.accuracy,
          }

          setUserLocation(location)

          setLocationMessage(
              `Местоположение определено, точность около ${Math.round(
                  location.accuracy,
              )} м`,
          )

          setIsGettingLocation(false)
        },

        (error) => {
          console.error(
              'Ошибка геолокации:',
              error,
          )

          let message =
              'Не удалось определить местоположение'

          if (error.code === 1) {
            message =
                'Доступ к местоположению запрещён. Разрешите геолокацию для сайта в настройках браузера.'
          }

          if (error.code === 2) {
            message =
                'Местоположение сейчас недоступно. Включите геолокацию и Wi-Fi, затем попробуйте снова.'
          }

          if (error.code === 3) {
            message =
                'Истекло время ожидания геолокации. Попробуйте ещё раз.'
          }

          setErrorMessage(message)
          setLocationMessage('')
          setIsGettingLocation(false)
        },

        {
          enableHighAccuracy: false,
          timeout: 30000,
          maximumAge: 300000,
        },
    )
  }

  function removeUserLocation() {
    setUserLocation(null)
    setLocationMessage('')
    setErrorMessage('')
  }

  async function handleSubmit(event) {
    event.preventDefault()

    const normalizedCity = city.trim()

    if (!normalizedCity) {
      setErrorMessage('Укажите город')
      return
    }

    if (selectedInterests.length === 0) {
      setErrorMessage(
          'Выберите хотя бы один интерес',
      )

      return
    }

    try {
      setIsLoading(true)
      setErrorMessage('')
      setShowCityResults(false)

      const response = await fetch(
          `${API_URL}/routes/build`,
          {
            method: 'POST',

            headers: {
              'Content-Type':
                  'application/json',
            },

            body: JSON.stringify({
              city: normalizedCity,

              timeHours:
                  Number(time),

              availableTimeMinutes:
                  Number(time) * 60,

              interests:
              selectedInterests,

              budget,

              transport,

              startLocation:
                  userLocation
                      ? {
                        latitude:
                        userLocation.latitude,

                        longitude:
                        userLocation.longitude,
                      }
                      : null,
            }),
          },
      )

      const data = await response.json()

      if (!response.ok) {
        const message = data.details
            ? `${data.message}: ${data.details}`
            : data.message ||
            'Не удалось построить маршрут'

        throw new Error(message)
      }

      setRouteData(data)
    } catch (error) {
      console.error(
          'Ошибка построения маршрута:',
          error,
      )

      setErrorMessage(error.message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
      <div className="app">
        <header className="header">
          <div className="logo">
            <div className="logo-icon">
              <MapPin size={24} />
            </div>

            <div className="logo-text">
              <strong>RouteCraft</strong>

              <span>
              Ваш идеальный маршрут
            </span>
            </div>
          </div>

          <nav className="navigation">
            <a
                href="#constructor"
                className="active"
            >
              Маршрут
            </a>

            <a href="#result">
              О маршруте
            </a>

            <a href="#about">
              Как это работает
            </a>
          </nav>

          <div className="header-weather">
            <CloudSun size={30} />

            <div>
              <strong>
                {routeData.weather
                    ?.temperature === null
                    ? '--'
                    : routeData.weather
                        ?.temperature}
                °C
              </strong>

              <span>
              {routeData.weather
                      ?.description ||
                  'Нет данных'}
            </span>
            </div>

            <div className="header-city">
              {routeData.city?.name ||
                  city}
            </div>
          </div>
        </header>

        <main className="main">
          <section
              className="workspace"
              id="constructor"
          >
            <form
                className="card form-card"
                onSubmit={handleSubmit}
            >
              <div className="form-heading">
              <span className="eyebrow">
                Персональный маршрут
              </span>

                <h1>
                  Создайте свой маршрут
                </h1>

                <p>
                  Выберите город, интересы и
                  используйте своё местоположение
                  как начало маршрута.
                </p>
              </div>

              <label className="field city-field">
                <span>Город</span>

                <div className="input-wrapper">
                  <Search size={18} />

                  <input
                      type="text"
                      value={city}
                      placeholder="Начните вводить город"
                      autoComplete="off"
                      onChange={(event) => {
                        setCity(
                            event.target.value,
                        )

                        setShowCityResults(true)
                        setErrorMessage('')
                      }}
                      onFocus={() => {
                        if (
                            cityResults.length > 0
                        ) {
                          setShowCityResults(true)
                        }
                      }}
                  />

                  {isSearchingCity && (
                      <span className="city-search-loader" />
                  )}
                </div>

                {showCityResults &&
                    cityResults.length > 0 && (
                        <div className="city-results">
                          {cityResults.map(
                              (cityResult) => (
                                  <button
                                      key={cityResult.id}
                                      type="button"
                                      className="city-result"
                                      onClick={() =>
                                          selectCity(
                                              cityResult,
                                          )
                                      }
                                  >
                                    <MapPin size={17} />

                                    <span>
                            <strong>
                              {
                                cityResult.name
                              }
                            </strong>

                            <small>
                              {
                                cityResult.displayName
                              }
                            </small>
                          </span>
                                  </button>
                              ),
                          )}
                        </div>
                    )}
              </label>

              <div className="field">
              <span>
                Стартовая точка
              </span>

                <button
                    type="button"
                    className={
                      userLocation
                          ? 'location-button active'
                          : 'location-button'
                    }
                    onClick={
                      userLocation
                          ? removeUserLocation
                          : getUserLocation
                    }
                    disabled={
                      isGettingLocation
                    }
                >
                  {isGettingLocation ? (
                      <LoaderCircle
                          size={19}
                          className="location-spinner"
                      />
                  ) : userLocation ? (
                      <Crosshair size={19} />
                  ) : (
                      <LocateFixed size={19} />
                  )}

                  {isGettingLocation
                      ? 'Определяем...'
                      : userLocation
                          ? 'Местоположение выбрано'
                          : 'Использовать моё местоположение'}
                </button>

                {locationMessage && (
                    <small className="location-message">
                      {locationMessage}
                    </small>
                )}

                {userLocation && (
                    <small className="location-coordinates">
                      {userLocation.latitude.toFixed(
                          5,
                      )}
                      ,{' '}
                      {userLocation.longitude.toFixed(
                          5,
                      )}
                      . Нажмите ещё раз, чтобы
                      удалить.
                    </small>
                )}
              </div>

              <label className="field">
              <span>
                Доступное время
              </span>

                <select
                    value={time}
                    onChange={(event) =>
                        setTime(
                            event.target.value,
                        )
                    }
                >
                  <option value="2">
                    2 часа
                  </option>

                  <option value="3">
                    3 часа
                  </option>

                  <option value="4">
                    4 часа
                  </option>

                  <option value="6">
                    6 часов
                  </option>

                  <option value="8">
                    8 часов
                  </option>
                </select>
              </label>

              <div className="field">
              <span>
                Интересы

                <small>
                  {' '}
                  выберите один или несколько
                </small>
              </span>

                <div className="interests">
                  {interests.map(
                      (interest) => {
                        const Icon =
                            interest.icon

                        const selected =
                            selectedInterests.includes(
                                interest.id,
                            )

                        return (
                            <button
                                key={interest.id}
                                type="button"
                                className={
                                  selected
                                      ? 'interest-button selected'
                                      : 'interest-button'
                                }
                                onClick={() =>
                                    toggleInterest(
                                        interest.id,
                                    )
                                }
                            >
                              <Icon size={18} />

                              {interest.label}
                            </button>
                        )
                      },
                  )}
                </div>
              </div>

              <label className="field">
              <span>
                Бюджет на человека
              </span>

                <select
                    value={budget}
                    onChange={(event) =>
                        setBudget(
                            event.target.value,
                        )
                    }
                >
                  <option value="0-1000">
                    До 1 000 ₽
                  </option>

                  <option value="1500-2500">
                    1 500–2 500 ₽
                  </option>

                  <option value="2500-5000">
                    2 500–5 000 ₽
                  </option>

                  <option value="5000+">
                    Более 5 000 ₽
                  </option>
                </select>
              </label>

              <label className="field">
              <span>
                Способ передвижения
              </span>

                <select
                    value={transport}
                    onChange={(event) =>
                        setTransport(
                            event.target.value,
                        )
                    }
                >
                  <option value="walking">
                    Пешком
                  </option>

                  <option value="public">
                    Общественный транспорт
                  </option>

                  <option value="car">
                    Автомобиль
                  </option>
                </select>
              </label>

              {errorMessage && (
                  <div className="form-error">
                    {errorMessage}
                  </div>
              )}

              <button
                  className="build-button"
                  type="submit"
                  disabled={
                      isLoading ||
                      !city.trim() ||
                      selectedInterests.length === 0
                  }
              >
                <Route size={20} />

                {isLoading
                    ? 'Строим маршрут...'
                    : 'Построить маршрут'}
              </button>

              <p className="form-note">
                Без геолокации маршрут начинается
                от центра выбранного города.
              </p>
            </form>

            <div className="content">
              <section className="card map-card">
                <MapContainer
                    center={mapCenter}
                    zoom={13}
                    scrollWheelZoom
                    className="map"
                >
                  <ChangeMapView
                      center={mapCenter}
                      routeCoordinates={
                          routeData.routeCoordinates ||
                          []
                      }
                      userLocation={
                        userLocation
                      }
                  />

                  <TileLayer
                      attribution="&copy; OpenStreetMap contributors"
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  {userLocation && (
                      <Marker
                          position={[
                            userLocation.latitude,
                            userLocation.longitude,
                          ]}
                          icon={createUserMarkerIcon()}
                      >
                        <Popup>
                          <strong>
                            Ваше местоположение
                          </strong>

                          <br />

                          Начало маршрута
                        </Popup>
                      </Marker>
                  )}

                  {routeData.points.map(
                      (point) => (
                          <Marker
                              key={point.id}
                              position={[
                                point.latitude,
                                point.longitude,
                              ]}
                              icon={createRouteMarkerIcon(
                                  point.order,
                              )}
                          >
                            <Popup>
                              <strong>
                                {point.name}
                              </strong>

                              <br />

                              {
                                point.categoryLabel
                              }
                            </Popup>
                          </Marker>
                      ),
                  )}

                  {routeData
                          .routeCoordinates.length >
                      1 && (
                          <Polyline
                              positions={
                                routeData.routeCoordinates
                              }
                              pathOptions={{
                                color: '#6f4ef6',
                                weight: 5,
                              }}
                          />
                      )}
                </MapContainer>

                {isLoading && (
                    <div className="loading-overlay">
                      <div className="spinner" />

                      <span>
                    Подбираем
                    достопримечательности...
                  </span>
                    </div>
                )}
              </section>

              <section
                  className="result-grid"
                  id="result"
              >
                <article className="card route-summary">
                  <div className="card-heading">
                    <div>
                    <span className="eyebrow">
                      Результат
                    </span>

                      <h2>
                        Ваш маршрут
                      </h2>
                    </div>

                    <span className="ready-badge">
                    {routeData.points
                        .length > 0
                        ? 'Готов'
                        : 'Ожидание'}
                  </span>
                  </div>

                  <div className="metrics">
                    <div className="metric">
                      <Clock3 size={21} />

                      <strong>
                        {formatDuration(
                            routeData.summary
                                ?.totalDurationMinutes,
                        )}
                      </strong>

                      <span>
                      Продолжительность
                    </span>
                    </div>

                    <div className="metric">
                      <Route size={21} />

                      <strong>
                        {routeData.summary
                                ?.totalDistanceKm ||
                            0}{' '}
                        км
                      </strong>

                      <span>
                      Длина маршрута
                    </span>
                    </div>

                    <div className="metric">
                      <WalletCards size={21} />

                      <strong>
                        {formatPrice(
                            routeData.summary
                                ?.estimatedCost,
                        )}
                      </strong>

                      <span>
                      Стоимость
                    </span>
                    </div>
                  </div>

                  <div className="weather-card">
                    <div className="weather-main">
                      <CloudSun size={42} />

                      <div>
                        <strong>
                          {routeData.weather
                              ?.temperature ===
                          null
                              ? '--'
                              : routeData
                                  .weather
                                  ?.temperature}
                          °C
                        </strong>

                        <span>
                        {routeData.weather
                                ?.description ||
                            'Нет данных'}
                      </span>
                      </div>
                    </div>

                    <div className="weather-details">
                      <div>
                      <span>
                        Ощущается как
                      </span>

                        <strong>
                          {routeData.weather
                                  ?.apparentTemperature ??
                              '--'}
                          °C
                        </strong>
                      </div>

                      <div>
                      <span>
                        Влажность
                      </span>

                        <strong>
                          {routeData.weather
                              ?.humidity ?? '--'}
                          %
                        </strong>
                      </div>

                      <div>
                      <span>
                        Ветер
                      </span>

                        <strong>
                          {routeData.weather
                              ?.windSpeed ?? '--'}{' '}
                          м/с
                        </strong>
                      </div>
                    </div>
                  </div>
                </article>

                <article className="card itinerary">
                  <div className="card-heading">
                    <div>
                    <span className="eyebrow">
                      План прогулки
                    </span>

                      <h2>
                        Порядок посещения
                      </h2>
                    </div>
                  </div>

                  <div className="places-list">
                    {routeData.points
                        .length === 0 ? (
                        <div className="empty-route">
                          Выберите параметры и
                          постройте маршрут.
                        </div>
                    ) : (
                        routeData.points.map(
                            (place) => (
                                <div
                                    className="place-item"
                                    key={place.id}
                                >
                                  <div className="place-number">
                                    {place.order}
                                  </div>

                                  <div className="place-icon">
                                    <MapPin
                                        size={21}
                                    />
                                  </div>

                                  <div className="place-info">
                                    <strong>
                                      {place.name}
                                    </strong>

                                    <span>
                              {
                                place.categoryLabel
                              }
                            </span>
                                  </div>

                                  <span className="place-duration">
                            {
                              place.visitDurationMinutes
                            }{' '}
                                    мин
                          </span>

                                  <span className="place-price">
                            {formatPrice(
                                place.estimatedPrice,
                            )}
                          </span>
                                </div>
                            ),
                        )
                    )}
                  </div>
                </article>
              </section>
            </div>
          </section>

          <section
              className="card explanation"
              id="about"
          >
            <Route size={26} />

            <div>
              <strong>
                Как работает сервис
              </strong>

              <p>
                Пользователь разрешает доступ к
                геолокации. Координаты отправляются
                на Node.js backend и используются как
                стартовая точка маршрута.
              </p>
            </div>
          </section>
        </main>
      </div>
  )
}

export default App