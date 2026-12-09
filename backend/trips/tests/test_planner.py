from datetime import UTC, datetime, timedelta
from unittest.mock import patch

from django.test import SimpleTestCase

from trips.services import planner
from trips.services.routing import Route
from trips.services.weather import Forecast

DEPARTURE = datetime(2026, 12, 7, 22, 0, tzinfo=UTC)


def straight_route(latitude, hours):
    """100 miles in two segments; the second one is driven at half the speed."""
    return Route(
        points=[(-100.0, latitude), (-99.0, latitude), (-98.0, latitude)],
        miles=[0.0, 50.0, 100.0],
        seconds=[0.0, hours * 1200.0, hours * 3600.0],
    )


class CheckpointTests(SimpleTestCase):
    def test_every_interval_plus_the_destination(self):
        self.assertEqual(planner.checkpoint_miles(60, 25), [0, 25, 50, 60])
        self.assertEqual(planner.checkpoint_miles(50, 25), [0, 25, 50])
        self.assertEqual(planner.checkpoint_miles(8, 10), [0, 8])

    def test_each_one_covers_half_way_to_its_neighbours(self):
        self.assertEqual(planner.miles_covered([0, 25, 50, 60]), [12.5, 25, 17.5, 5])

    def test_position_and_time_follow_the_speed_of_each_segment(self):
        route = straight_route(40, hours=3)
        self.assertEqual(route.at_mile(0), ((-100, 40), 0))
        self.assertEqual(route.at_mile(25), ((-99.5, 40), 1800))
        self.assertEqual(route.at_mile(75), ((-98.5, 40), 7200))
        self.assertEqual(route.at_mile(100), ((-98, 40), 10800))

    def test_road_between_two_miles(self):
        route = straight_route(40, hours=3)
        self.assertEqual(route.between(25, 75), [(-99.5, 40), (-99, 40), (-98.5, 40)])
        self.assertEqual(route.between(0, 50), [(-100, 40), (-99, 40)])
        self.assertEqual(route.between(50, 100), [(-99, 40), (-98, 40)])


class PlanTripTests(SimpleTestCase):
    def plan(self, routes, wind_by_latitude, cargo_lb=0):
        """`wind_by_latitude` gives the wind for each hour after the start of December 7."""

        def forecasts(points, start, end):
            self.window = (start, end)
            midnight = datetime(2026, 12, 7, tzinfo=UTC)
            zeros = [0.0] * 96
            return [
                Forecast(midnight, [wind_by_latitude[lat](h) for h in range(96)], zeros, zeros)
                for _, lat in points
            ]

        with (
            patch.object(planner, "find_routes", return_value=routes),
            patch.object(planner, "fetch_forecasts", side_effect=forecasts),
        ):
            return planner.plan_trip((-100, 40), (-98, 40), DEPARTURE, cargo_lb, 50)

    def test_uses_the_weather_at_the_eta_across_midnight(self):
        """The storm starts at midnight: the truck leaves at 22:00 and arrives at 01:00."""
        plan = self.plan([straight_route(40, hours=3)], {40: lambda h: 60 if h >= 24 else 5})
        checkpoints = plan.routes[0].checkpoints
        self.assertEqual(
            [c.eta.strftime("%d %H:%M") for c in checkpoints], ["07 22:00", "07 23:00", "08 01:00"]
        )
        self.assertEqual([c.conditions.wind_mph for c in checkpoints], [5, 5, 60])
        self.assertIsNone(plan.recommended_id)

    def test_recommends_the_safer_route_over_the_faster_one(self):
        routes = [straight_route(40, 3), straight_route(41, 4)]
        plan = self.plan(routes, {40: lambda h: 46, 41: lambda h: 10})
        self.assertEqual(plan.recommended_id, 1)
        self.assertEqual([(r.id, r.route) for r in plan.routes], [(1, routes[1]), (2, routes[0])])

    def test_cargo_weight_changes_the_result(self):
        routes = [straight_route(40, 3)]
        self.assertEqual(self.plan(routes, {40: lambda h: 46}, 30_000).recommended_id, 1)
        self.assertIsNone(self.plan(routes, {40: lambda h: 46}, 30_001).recommended_id)

    def test_the_heatmap_covers_every_hour_and_does_not_repeat_shared_points(self):
        shared_start = [straight_route(40, 3), straight_route(41, 4)]
        shared_start[1].points[0] = shared_start[0].points[0]
        plan = self.plan(shared_start, {40: lambda h: h - 22, 41: lambda h: 0})
        self.assertEqual(len(plan.heatmap), 5)
        # Hour 0 is the departure (22:00, calm) and hour 25 is the next day at 23:00.
        wind = plan.heatmap[0].intensity["wind"]
        self.assertEqual((len(wind), wind[0], wind[25]), (49, 1, 2))

    def test_the_forecast_covers_the_slider_and_long_trips(self):
        self.plan([straight_route(40, 3)], {40: lambda h: 0})
        self.assertEqual(self.window, (DEPARTURE, DEPARTURE + timedelta(hours=48)))
        self.plan([straight_route(40, 60)], {40: lambda h: 0})
        self.assertEqual(self.window[1], DEPARTURE + timedelta(hours=60))
