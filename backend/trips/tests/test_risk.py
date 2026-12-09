from django.test import SimpleTestCase

from trips.services.risk import RiskLevel, assess, rain_level, snow_level, wind_level

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = RiskLevel


class LevelTests(SimpleTestCase):
    def check(self, function, cases):
        for *arguments, expected in cases:
            with self.subTest(arguments=arguments):
                self.assertEqual(function(*arguments), expected)

    def test_wind_with_a_light_load(self):
        self.check(
            lambda mph: wind_level(mph, 10_000),
            [
                (0, LOW),
                (24, LOW),
                (24.9, LOW),
                (25, MODERATE),
                (34, MODERATE),
                (34.5, MODERATE),  # Between two rows of the table.
                (35, HIGH),
                (44.9, HIGH),
                (45, SEVERE),
                (54, SEVERE),
                (54.9, SEVERE),
                (55, NO_TRAVEL),
                (80, NO_TRAVEL),
            ],
        )

    def test_cargo_weight_limits(self):
        self.check(
            wind_level,
            [
                (55, 0, NO_TRAVEL),
                (45, 30_000, SEVERE),  # The rule says "more than".
                (45, 30_001, NO_TRAVEL),
                (54, 30_001, NO_TRAVEL),
                (44.9, 30_001, HIGH),
                (35, 40_000, HIGH),
                (35, 40_001, SEVERE),
                (44, 40_001, SEVERE),
                (45, 40_001, NO_TRAVEL),
                (34.9, 80_000, MODERATE),  # Below 35 mph the load does not matter.
            ],
        )

    def test_rain(self):
        self.check(
            rain_level,
            [
                (0, LOW),
                (0.099, LOW),
                (0.10, MODERATE),
                (0.249, MODERATE),
                (0.25, HIGH),
                (0.499, HIGH),
                (0.50, SEVERE),
                (1.00, SEVERE),  # No Travel is "more than" 1.00.
                (1.001, NO_TRAVEL),
            ],
        )

    def test_snow(self):
        self.check(
            snow_level,
            [
                (0, LOW),
                (0.49, LOW),
                (0.5, MODERATE),
                (0.99, MODERATE),
                (1.0, HIGH),
                (1.99, HIGH),
                (2.0, SEVERE),
                (3.0, SEVERE),  # No Travel is "more than" 3.0.
                (3.01, NO_TRAVEL),
            ],
        )


class AssessTests(SimpleTestCase):
    def test_the_worst_factor_decides(self):
        self.assertEqual(assess(0, 0, 0, 0).level, LOW)
        self.assertEqual(assess(26, 0, 0, 0).level, MODERATE)
        self.assertEqual(assess(26, 0.3, 0, 0).level, HIGH)
        self.assertEqual(assess(26, 0.3, 2.5, 0).level, SEVERE)

    def test_cargo_only_changes_wind(self):
        risk = assess(36, 0.3, 1.5, 45_000)
        self.assertEqual((risk.wind, risk.rain, risk.snow), (SEVERE, HIGH, HIGH))
