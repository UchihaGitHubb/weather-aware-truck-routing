from django.test import SimpleTestCase

from trips.services.heatmap import RAIN_BANDS, SNOW_BANDS, WIND_BANDS, _intensity
from trips.services.risk import rain_level, snow_level, wind_level


class IntensityTests(SimpleTestCase):
    def wind(self, mph, cargo_lb=0):
        return _intensity(mph, wind_level(mph, cargo_lb), WIND_BANDS)

    def test_decimals_show_how_close_the_next_level_is(self):
        self.assertEqual([self.wind(mph) for mph in (0, 12.5, 25, 30, 35)], [1, 1.5, 2, 2.5, 3])

    def test_cargo_weight_counts(self):
        self.assertEqual(self.wind(40, cargo_lb=40_000), 3.5)
        self.assertEqual(self.wind(40, cargo_lb=40_001), 4.5)
        self.assertEqual(self.wind(50, cargo_lb=30_001), 5)

    def test_the_whole_number_is_always_the_official_level(self):
        cases = (
            (lambda mph: wind_level(mph, 0), WIND_BANDS, 0.1),
            (rain_level, RAIN_BANDS, 0.001),
            (snow_level, SNOW_BANDS, 0.01),
        )
        for level, bands, step in cases:
            for i in range(1200):
                value = round(i * step, 3)
                self.assertEqual(int(_intensity(value, level(value), bands)), level(value), value)
