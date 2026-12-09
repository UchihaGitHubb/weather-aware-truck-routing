"""Hourly forecasts from Open-Meteo, in mph and inches, always in UTC."""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta

from django.core.cache import caches

from .http import ExternalServiceError, get_json

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
HOURLY_FIELDS = ("wind_speed_10m", "rain", "showers", "snowfall")
CACHE_SECONDS = 30 * 60
POINTS_PER_REQUEST = 100
PARALLEL_REQUESTS = 4
# The free plan allows 600 places per minute. Only trips with more places than this use
# a coarser grid, where nearby checkpoints share a forecast. Sizes are in degrees.
MAX_PLACES = 500
GRID_SIZES = (0.01, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5)
HOUR = timedelta(hours=1)


@dataclass(frozen=True)
class Conditions:
    wind_mph: float  # Sustained wind, not gusts.
    rain_in: float  # Inches per hour.
    snow_in: float  # Inches per hour.


@dataclass(frozen=True)
class Forecast:
    start: datetime  # Time of the first hourly value.
    wind: list
    rain: list
    snow: list

    def at(self, moment):
        """Conditions at any minute.

        Wind is a reading at the exact hour, so we interpolate between two readings.
        Rain and snow are totals for the hour *before* their timestamp: for 14:20 the
        right value is the one stamped 15:00.
        """
        position = (moment - self.start) / HOUR
        hour = int(position)
        if position < 0 or hour + 1 >= len(self.wind):
            raise ExternalServiceError("The forecast does not cover this trip.")
        wind = self.wind[hour] + (self.wind[hour + 1] - self.wind[hour]) * (position - hour)
        return Conditions(round(wind, 1), self.rain[hour + 1], self.snow[hour + 1])


def fetch_forecasts(points, start, end):
    """One forecast per (lon, lat) point, in the same order, covering start to end.

    Whole days are requested so a new departure hour can reuse the cache.
    """
    cache = caches["forecasts"]
    first_day, last_day = start.date(), (end + HOUR).date()
    places = _snap_to_grid(points)
    keys = {place: f"{place[0]},{place[1]}:{first_day}:{last_day}" for place in places}

    cached = cache.get_many(keys.values())
    found = {place: cached[key] for place, key in keys.items() if key in cached}
    missing = [place for place in keys if place not in found]
    batches = [
        missing[i : i + POINTS_PER_REQUEST] for i in range(0, len(missing), POINTS_PER_REQUEST)
    ]
    with ThreadPoolExecutor(PARALLEL_REQUESTS) as pool:
        for forecasts in pool.map(lambda batch: _request(batch, first_day, last_day), batches):
            cache.set_many({keys[p]: f for p, f in forecasts.items()}, CACHE_SECONDS)
            found.update(forecasts)
    return [found[place] for place in places]


def _snap_to_grid(points):
    """Uses the finest grid that stays within MAX_PLACES."""
    for size in GRID_SIZES:
        places = [tuple(round(round(v / size) * size, 2) for v in point) for point in points]
        if len(set(places)) <= MAX_PLACES:
            break
    return places


def _request(places, first_day, last_day):
    data = get_json(
        FORECAST_URL,
        {
            "longitude": ",".join(str(lon) for lon, _ in places),
            "latitude": ",".join(str(lat) for _, lat in places),
            "hourly": ",".join(HOURLY_FIELDS),
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "timezone": "UTC",
            "start_date": first_day.isoformat(),
            "end_date": last_day.isoformat(),
        },
        "weather",
    )
    items = data if isinstance(data, list) else [data]  # One place comes without a list.
    if len(items) != len(places):
        raise ExternalServiceError("The weather service returned an unexpected forecast.")
    start = datetime.combine(first_day, time(), UTC)
    return {place: _parse(item["hourly"], start) for place, item in zip(places, items)}


def _parse(hourly, start):
    # A missing value must never be read as calm weather.
    if any(value is None for field in HOURLY_FIELDS for value in hourly[field]):
        raise ExternalServiceError("The forecast for this trip is incomplete.")
    # Open-Meteo splits rain into large-scale rain and local showers.
    rain = [round(a + b, 3) for a, b in zip(hourly["rain"], hourly["showers"])]
    return Forecast(start, hourly["wind_speed_10m"], rain, hourly["snowfall"])
