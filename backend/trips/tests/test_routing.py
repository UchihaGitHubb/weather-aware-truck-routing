from unittest.mock import patch

from django.core.cache import cache
from django.test import SimpleTestCase

from trips.services import routing
from trips.services.geo import offset_point, simplify
from trips.services.http import ExternalServiceError

ORIGIN, DESTINATION = (-100.0, 40.0), (-99.0, 40.0)


def make_route(latitude, hours=1.0):
    """A straight route at the given latitude; a different latitude is a different road."""
    points = [(-100 + i / 10, latitude) for i in range(11)]
    steps = len(points) - 1
    return routing.Route(
        points,
        [i * 10.0 for i in range(steps + 1)],
        [i * hours * 3600 / steps for i in range(steps + 1)],
    )


class FindRoutesTests(SimpleTestCase):
    def setUp(self):
        cache.clear()

    def find(self, *responses):
        """Each response answers one OSRM request, in order."""
        with patch.object(routing, "_request_routes", side_effect=responses) as self.request:
            return routing.find_routes(ORIGIN, DESTINATION)

    def test_uses_osrm_alternatives_when_there_are_three(self):
        routes = self.find([make_route(40), make_route(41), make_route(42)])
        self.assertEqual(len(routes), 3)
        self.assertEqual(self.request.call_count, 1)

    def test_fills_missing_routes_with_detours(self):
        routes = self.find([make_route(40)], [make_route(41)], [make_route(42)])
        self.assertEqual(len(routes), 3)

    def test_skips_repeated_and_slow_detours(self):
        good = [make_route(43, 1.2)], [make_route(44, 1.3)]
        routes = self.find(
            [make_route(40)],
            [make_route(40)],  # Same road.
            [make_route(41, hours=1.7)],  # Too slow.
            *good,
        )
        self.assertEqual([route.points[0][1] for route in routes], [40, 43, 44])

    def test_a_failed_detour_keeps_the_other_routes(self):
        routes = self.find(
            [make_route(40)], ExternalServiceError("down"), [make_route(41)], [make_route(42)]
        )
        self.assertEqual(len(routes), 3)

    def test_fastest_route_comes_first(self):
        routes = self.find([make_route(40, 1.4), make_route(41, 1.0), make_route(42, 1.2)])
        self.assertEqual([route.points[0][1] for route in routes], [41, 42, 40])

    def test_no_route(self):
        with self.assertRaises(routing.NoRouteError):
            self.find([])

    def test_second_search_uses_the_cache(self):
        self.find([make_route(40), make_route(41), make_route(42)])
        self.find()
        self.assertEqual(self.request.call_count, 0)


class WithoutLoopsTests(SimpleTestCase):
    def clean(self, points):
        steps = range(len(points))
        return routing._without_loops(
            routing.Route(list(points), [i * 10.0 for i in steps], [i * 60.0 for i in steps])
        )

    def test_a_side_trip_is_removed_from_the_road_miles_and_time(self):
        """The truck goes A-B, enters a side road to C, comes back to B and follows to D."""
        route = self.clean("ABCBD")
        self.assertEqual("".join(route.points), "ABD")
        self.assertEqual((route.miles, route.seconds), ([0, 10, 20], [0, 60, 120]))

    def test_a_loop_around_the_block_is_removed(self):
        self.assertEqual("".join(self.clean("ABCDEBF").points), "ABF")

    def test_a_point_seen_only_inside_a_removed_loop_can_appear_again(self):
        self.assertEqual("".join(self.clean("ABCBDCE").points), "ABDCE")

    def test_a_route_without_loops_does_not_change(self):
        route = make_route(40)
        clean = routing._without_loops(route)
        self.assertEqual((clean.points, clean.miles), (route.points, route.miles))


class OsrmResponseTests(SimpleTestCase):
    def request(self, body):
        with patch.object(routing, "get_json", return_value=body):
            return routing._request_routes([ORIGIN, DESTINATION])

    def test_no_road_is_not_a_service_failure(self):
        self.assertEqual(self.request({"code": "NoRoute"}), [])

    def test_other_osrm_errors_are_failures(self):
        with self.assertRaises(ExternalServiceError):
            self.request({"code": "InvalidQuery"})


class ParseRouteTests(SimpleTestCase):
    def test_running_totals_match_osrm_total_time(self):
        route = routing._parse_route(
            {
                "duration": 120,
                "geometry": {"coordinates": [[0, 0], [1, 0], [2, 0]]},
                "legs": [{"annotation": {"distance": [1609.344, 1609.344], "duration": [40, 60]}}],
            }
        )
        self.assertEqual(route.miles, [0, 1, 2])
        self.assertEqual(route.seconds, [0, 48, 120])


class GeoTests(SimpleTestCase):
    def test_offset_point_moves_to_each_side(self):
        self.assertGreater(offset_point(ORIGIN, DESTINATION, 0.5, 0.1)[1], 40)
        self.assertLess(offset_point(ORIGIN, DESTINATION, 0.5, -0.1)[1], 40)

    def test_simplify_keeps_corners_and_drops_straight_points(self):
        self.assertEqual(
            simplify([(0, 0), (1, 0), (2, 0), (2, 1), (2, 2)]), [(0, 0), (2, 0), (2, 2)]
        )
