from django.test import SimpleTestCase

from trips.services.recommendation import rank, recommend, summarize
from trips.services.risk import RiskLevel

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = RiskLevel


def route(hours=10, **miles):
    """route(severe=5) is a 100 mile route with 5 Severe miles and the rest Low."""
    stretches = [(length, RiskLevel[name.upper()]) for name, length in miles.items()]
    return summarize([*stretches, (100 - sum(miles.values()), LOW)], hours * 3600)


class SummaryTests(SimpleTestCase):
    def test_miles_by_level_average_and_worst(self):
        summary = summarize([(50, LOW), (25, HIGH), (25, LOW)], 5400)
        self.assertEqual(summary.miles_by_level[LOW], 75)
        self.assertEqual(summary.miles_by_level[HIGH], 25)
        self.assertEqual(summary.average_risk, 1.5)  # (75 * 1 + 25 * 3) / 100
        self.assertEqual((summary.worst_level, summary.minutes), (HIGH, 90))


class PreferenceTests(SimpleTestCase):
    def assertBest(self, routes, position, reason):
        best, text = recommend(routes)
        self.assertEqual(best, position)
        self.assertIn(reason, text)

    def test_1_fewest_severe_miles(self):
        """Even when that route is slower and has more High miles."""
        self.assertBest(
            [route(10, severe=6), route(12, severe=5, high=50)], 1, "fewer Severe miles (5.0 vs 6.0)"
        )

    def test_2_then_fewest_high_miles(self):
        self.assertBest(
            [route(10, severe=5, high=11), route(12, severe=5, high=10, moderate=50)],
            1,
            "fewer High miles (10.0 vs 11.0)",
        )

    def test_3_then_lowest_average_risk(self):
        self.assertBest(
            [route(10, high=10, moderate=30), route(12, high=10, moderate=20)],
            1,
            "lower average risk (1.4 vs 1.5)",
        )

    def test_small_differences_in_average_risk_are_not_a_tie(self):
        """New York to Los Angeles: 90 and 70 Moderate miles both average about 1.03."""
        long_routes = [
            summarize([(2703.9, LOW), (90, MODERATE)], 49.8 * 3600),
            summarize([(2709.5, LOW), (70, MODERATE)], 50 * 3600),
        ]
        self.assertBest(long_routes, 1, "lower average risk (1.025 vs 1.032)")

    def test_4_then_shortest_time(self):
        self.assertBest([route(12, high=10), route(10, high=10)], 1, "faster")

    def test_the_reason_is_true_when_a_worse_route_has_a_lower_average(self):
        """The first route has the lowest average of all, but it has Severe miles."""
        routes = [route(severe=1), route(moderate=50), route(moderate=40)]
        self.assertEqual(rank(routes), [2, 1, 0])
        self.assertBest(routes, 2, "Compared with the next best route, it has a lower average")

    def test_a_no_travel_route_is_last(self):
        routes = [route(10, no_travel=1), route(20, severe=99), route(15, severe=50)]
        self.assertEqual(rank(routes), [2, 1, 0])

    def test_a_very_short_no_travel_stretch_still_counts(self):
        """It rounds to 0.0 miles, but the truck would still have to cross it."""
        self.assertBest([route(10, no_travel=0.01), route(12, severe=50)], 1, "No Travel")

    def test_nothing_is_recommended_when_every_route_is_no_travel(self):
        self.assertBest([route(no_travel=1), route(no_travel=2)], None, "another departure time")

    def test_a_single_route(self):
        self.assertBest([route(severe=5)], 0, "only route")
