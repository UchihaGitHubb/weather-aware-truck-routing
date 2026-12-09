"""Builds three different driving routes between two places using OSRM.

OSRM offers alternatives only when it finds good ones, so it often returns one or two
routes. We fill the gap by asking for routes through a point beside the direct line, and
then cut out any loop the truck would only drive to touch that exact point.
"""

from bisect import bisect_left, bisect_right
from dataclasses import dataclass

from django.core.cache import cache

from .geo import offset_point
from .http import ExternalServiceError, get_json

OSRM_URL = "https://router.project-osrm.org/route/v1/driving/"
METERS_PER_MILE = 1609.344
CACHE_SECONDS = 60 * 60
INCOMPLETE_CACHE_SECONDS = 5 * 60  # Fewer than three routes: try again soon.

ROUTE_COUNT = 3
# (position along the line, distance from the line) for each detour, smallest first.
DETOURS = [
    (0.5, 0.1),
    (0.5, -0.1),
    (0.5, 0.18),
    (0.5, -0.18),
    (0.35, 0.12),
    (0.65, -0.12),
    (0.35, -0.12),
    (0.65, 0.12),
    (0.5, 0.3),
    (0.5, -0.3),
]
MAX_TIME_RATIO = 1.6  # A detour may take at most 60% longer than the fastest route.
MAX_SHARED = 0.8  # Two routes that share more than 80% of the road are the same option.


class NoRouteError(Exception):
    """There is no road between the two places."""


@dataclass(frozen=True)
class Route:
    points: list  # (lon, lat)
    miles: list  # Miles from the origin at each point.
    seconds: list  # Driving seconds from the origin at each point.

    @property
    def total_miles(self):
        return self.miles[-1]

    @property
    def total_seconds(self):
        return self.seconds[-1]

    def at_mile(self, mile):
        """Returns ((lon, lat), seconds from the origin), interpolated along the road."""
        end = min(max(bisect_left(self.miles, mile), 1), len(self.miles) - 1)
        start = end - 1
        length = self.miles[end] - self.miles[start]
        share = (mile - self.miles[start]) / length if length else 0.0
        (lon_a, lat_a), (lon_b, lat_b) = self.points[start], self.points[end]
        point = (lon_a + (lon_b - lon_a) * share, lat_a + (lat_b - lat_a) * share)
        seconds = self.seconds[start] + (self.seconds[end] - self.seconds[start]) * share
        return point, seconds

    def between(self, start_mile, end_mile):
        """The points of the road between two miles, cut exactly at both ends."""
        first, last = bisect_right(self.miles, start_mile), bisect_left(self.miles, end_mile)
        inside = self.points[first:last]
        return [self.at_mile(start_mile)[0], *inside, self.at_mile(end_mile)[0]]


def find_routes(origin, destination):
    """Returns up to three distinct routes, fastest first. Places are (lon, lat)."""
    key = "routes:%.4f,%.4f:%.4f,%.4f" % (*origin, *destination)
    routes = cache.get(key)
    if routes is None:
        routes = _build_routes(origin, destination)
        complete = len(routes) == ROUTE_COUNT
        cache.set(key, routes, CACHE_SECONDS if complete else INCOMPLETE_CACHE_SECONDS)
    return routes


def _build_routes(origin, destination):
    routes = []
    for candidate in _request_routes([origin, destination], alternatives=ROUTE_COUNT):
        if len(routes) < ROUTE_COUNT and _is_distinct(candidate, routes):
            routes.append(candidate)
    if not routes:
        raise NoRouteError("No road route was found between these places.")

    fastest = min(route.total_seconds for route in routes)
    for position, sideways in DETOURS:
        if len(routes) == ROUTE_COUNT:
            break
        via = offset_point(origin, destination, position, sideways)
        try:
            candidate = next(iter(_request_routes([origin, via, destination])), None)
        except ExternalServiceError:
            continue  # A failed detour must not lose the routes we already have.
        if candidate is None:
            continue
        candidate = _without_loops(candidate)
        in_time = candidate.total_seconds <= fastest * MAX_TIME_RATIO
        if in_time and _is_distinct(candidate, routes):
            routes.append(candidate)
    return sorted(routes, key=lambda route: route.total_seconds)


def _request_routes(stops, alternatives=None):
    coordinates = ";".join(f"{lon:.5f},{lat:.5f}" for lon, lat in stops)
    data = get_json(
        OSRM_URL + coordinates,
        {
            "overview": "full",
            "geometries": "geojson",
            "annotations": "distance,duration",
            "alternatives": alternatives or "false",
            "continue_straight": "true",
        },
        "routing",
        accept_status=(400,),  # OSRM answers 400 with code "NoRoute" when no road exists.
    )
    if data.get("code") == "NoRoute":
        return []
    if data.get("code") != "Ok":
        raise ExternalServiceError("The routing service could not process this trip.")
    return [_parse_route(item) for item in data["routes"]]


def _parse_route(item):
    """OSRM gives the length and time of each segment; we store running totals."""
    miles, seconds = [0.0], [0.0]
    for leg in item["legs"]:
        for meters, duration in zip(leg["annotation"]["distance"], leg["annotation"]["duration"]):
            miles.append(miles[-1] + meters / METERS_PER_MILE)
            seconds.append(seconds[-1] + duration)
    points = [tuple(point) for point in item["geometry"]["coordinates"]]
    if len(points) != len(miles):
        raise ExternalServiceError("The routing service returned an unexpected route.")
    # Segment times leave out turns and stops, so stretch them to match OSRM's total.
    scale = item["duration"] / seconds[-1] if seconds[-1] else 1
    return Route(points, miles, [value * scale for value in seconds])


def _segments(route):
    """Yields (undirected segment, miles)."""
    for i in range(1, len(route.points)):
        yield frozenset(route.points[i - 1 : i + 1]), route.miles[i] - route.miles[i - 1]


def _is_distinct(candidate, routes):
    for route in routes:
        known = {segment for segment, _ in _segments(route)}
        shared = sum(miles for segment, miles in _segments(candidate) if segment in known)
        if shared > candidate.total_miles * MAX_SHARED:
            return False
    return True


def _without_loops(route):
    """When the route returns to a point it already visited, drops everything in between.

    A detour point often falls on a side road, so the route goes in and comes back out.
    """
    points, miles, seconds = [route.points[0]], [0.0], [0.0]
    position = {route.points[0]: 0}
    for i in range(1, len(route.points)):
        point = route.points[i]
        if point in position:
            keep = position[point] + 1
            for dropped in points[keep:]:
                del position[dropped]
            del points[keep:], miles[keep:], seconds[keep:]
        else:
            position[point] = len(points)
            points.append(point)
            miles.append(miles[-1] + route.miles[i] - route.miles[i - 1])
            seconds.append(seconds[-1] + route.seconds[i] - route.seconds[i - 1])
    return Route(points, miles, seconds)
