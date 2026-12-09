"""Puts the pieces together: routes, checkpoints, weather, risk and recommendation."""

from dataclasses import dataclass
from datetime import datetime, timedelta

from .heatmap import hourly_intensity
from .recommendation import RouteSummary, rank, recommend, summarize
from .risk import Risk, assess
from .routing import Route, find_routes
from .weather import Conditions, fetch_forecasts

FORECAST_HOURS = 48  # The map slider shows this many hours after departure.


@dataclass(frozen=True)
class Checkpoint:
    mile: float
    miles_covered: float  # Length of road this checkpoint stands for.
    point: tuple  # (lon, lat)
    eta: datetime
    conditions: Conditions
    risk: Risk


@dataclass(frozen=True)
class PlannedRoute:
    id: int  # 1 is the best route.
    route: Route
    checkpoints: list
    summary: RouteSummary


@dataclass(frozen=True)
class HeatmapPoint:
    point: tuple  # (lon, lat)
    intensity: dict  # Hourly values for wind, rain and snow.


@dataclass(frozen=True)
class Plan:
    routes: list  # Best first.
    heatmap: list
    recommended_id: int | None
    reason: str


def plan_trip(origin, destination, departure, cargo_lb, interval_miles):
    """Places are (lon, lat) and `departure` is an aware datetime in UTC."""
    routes = find_routes(origin, destination)
    miles = [checkpoint_miles(route.total_miles, interval_miles) for route in routes]
    stops = [[route.at_mile(mile) for mile in marks] for route, marks in zip(routes, miles)]

    # All routes share one forecast request, which also covers the slider.
    longest = max(route.total_seconds for route in routes)
    end = departure + max(timedelta(seconds=longest), timedelta(hours=FORECAST_HOURS))
    points = [point for route_stops in stops for point, _ in route_stops]
    forecasts = fetch_forecasts(points, departure, end)
    next_forecast = iter(forecasts)

    checkpoints, summaries = [], []
    for route, marks, route_stops in zip(routes, miles, stops):
        route_checkpoints = []
        for mile, covered, (point, seconds) in zip(marks, miles_covered(marks), route_stops):
            eta = departure + timedelta(seconds=seconds)
            weather = next(next_forecast).at(eta)
            risk = assess(weather.wind_mph, weather.rain_in, weather.snow_in, cargo_lb)
            route_checkpoints.append(Checkpoint(mile, covered, point, eta, weather, risk))
        checkpoints.append(route_checkpoints)
        stretches = [(c.miles_covered, c.risk.level) for c in route_checkpoints]
        summaries.append(summarize(stretches, route.total_seconds))

    best, reason = recommend(summaries)
    return Plan(
        routes=[
            PlannedRoute(place, routes[i], checkpoints[i], summaries[i])
            for place, i in enumerate(rank(summaries), start=1)
        ],
        heatmap=[
            HeatmapPoint(point, hourly_intensity(forecast, departure, FORECAST_HOURS, cargo_lb))
            # Routes often share the first and last miles: one entry per point is enough.
            for point, forecast in dict(zip(points, forecasts)).items()
        ],
        recommended_id=None if best is None else 1,
        reason=reason,
    )


def checkpoint_miles(total_miles, interval):
    """The origin, every `interval` miles, and always the destination."""
    marks = [0.0]
    while marks[-1] + interval < total_miles:
        marks.append(marks[-1] + interval)
    return [*marks, total_miles]


def miles_covered(marks):
    """Each checkpoint stands for the road closest to it: halfway to each neighbour."""
    middles = [(a + b) / 2 for a, b in zip(marks, marks[1:])]
    edges = [marks[0], *middles, marks[-1]]
    return [end - start for start, end in zip(edges, edges[1:])]
