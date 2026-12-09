"""Risk rules from the assessment. Pure functions: no network, no Django.

Each level starts at its lower value, so 34.5 mph is still Moderate and 0.25 in/hr of
rain is High. The table uses ">" for No Travel rain and snow, so 1.00 and 3.0 are Severe.
"""

from dataclasses import dataclass
from enum import IntEnum


class RiskLevel(IntEnum):
    LOW = 1
    MODERATE = 2
    HIGH = 3
    SEVERE = 4
    NO_TRAVEL = 5


# Where Moderate, High and Severe start.
WIND_STARTS_MPH = (25, 35, 45)
RAIN_STARTS_IN = (0.10, 0.25, 0.50)
SNOW_STARTS_IN = (0.5, 1.0, 2.0)

NO_TRAVEL_WIND_MPH = 55  # At this speed or more.
NO_TRAVEL_RAIN_IN = 1.0  # More than this.
NO_TRAVEL_SNOW_IN = 3.0  # More than this.

NO_TRAVEL_CARGO_LB = 30_000  # A heavier load turns Severe wind into No Travel.
SEVERE_CARGO_LB = 40_000  # A heavier load turns High wind into Severe.


@dataclass(frozen=True)
class Risk:
    wind: RiskLevel
    rain: RiskLevel
    snow: RiskLevel

    @property
    def level(self):
        """The worst factor decides, so a calm factor never hides a dangerous one."""
        return max(self.wind, self.rain, self.snow)


def assess(wind_mph, rain_in, snow_in, cargo_lb):
    return Risk(wind_level(wind_mph, cargo_lb), rain_level(rain_in), snow_level(snow_in))


def wind_level(mph, cargo_lb):
    if mph >= NO_TRAVEL_WIND_MPH:
        return RiskLevel.NO_TRAVEL
    level = _level_from(mph, WIND_STARTS_MPH)
    if level == RiskLevel.SEVERE and cargo_lb > NO_TRAVEL_CARGO_LB:
        return RiskLevel.NO_TRAVEL
    if level == RiskLevel.HIGH and cargo_lb > SEVERE_CARGO_LB:
        return RiskLevel.SEVERE
    return level


def rain_level(inches_per_hour):
    if inches_per_hour > NO_TRAVEL_RAIN_IN:
        return RiskLevel.NO_TRAVEL
    return _level_from(inches_per_hour, RAIN_STARTS_IN)


def snow_level(inches_per_hour):
    if inches_per_hour > NO_TRAVEL_SNOW_IN:
        return RiskLevel.NO_TRAVEL
    return _level_from(inches_per_hour, SNOW_STARTS_IN)


def _level_from(value, starts):
    """Low, plus one level for each start the value has reached."""
    return RiskLevel(RiskLevel.LOW + sum(value >= start for start in starts))
