"""Hour by hour weather for the map slider, on the same scale as the risk levels.

The whole number is the risk level and the decimals say how close the next level is: 2.5
is Moderate, half way to High. The official rules live in risk.py; this only adds decimals
so the colors change little by little.
"""

from datetime import timedelta
from itertools import pairwise

from .risk import (
    NO_TRAVEL_RAIN_IN,
    NO_TRAVEL_SNOW_IN,
    NO_TRAVEL_WIND_MPH,
    RAIN_STARTS_IN,
    SNOW_STARTS_IN,
    WIND_STARTS_MPH,
    RiskLevel,
    assess,
)

WIND_BANDS = tuple(pairwise((0, *WIND_STARTS_MPH, NO_TRAVEL_WIND_MPH)))
RAIN_BANDS = tuple(pairwise((0, *RAIN_STARTS_IN, NO_TRAVEL_RAIN_IN)))
SNOW_BANDS = tuple(pairwise((0, *SNOW_STARTS_IN, NO_TRAVEL_SNOW_IN)))


def hourly_intensity(forecast, departure, hours, cargo_lb):
    """Wind, rain and snow intensity from the departure to `hours` later, every hour."""
    wind, rain, snow = [], [], []
    for hour in range(hours + 1):
        weather = forecast.at(departure + timedelta(hours=hour))
        risk = assess(weather.wind_mph, weather.rain_in, weather.snow_in, cargo_lb)
        wind.append(_intensity(weather.wind_mph, risk.wind, WIND_BANDS))
        rain.append(_intensity(weather.rain_in, risk.rain, RAIN_BANDS))
        snow.append(_intensity(weather.snow_in, risk.snow, SNOW_BANDS))
    return {"wind": wind, "rain": rain, "snow": snow}


def _intensity(value, level, bands):
    if level == RiskLevel.NO_TRAVEL:
        return float(level)
    for start, end in bands:
        if value < end:
            # Never rounds up to the next level.
            return level + int((value - start) / (end - start) * 10) / 10
    return level + 0.9  # Exactly on the last limit, which is still Severe for rain and snow.
