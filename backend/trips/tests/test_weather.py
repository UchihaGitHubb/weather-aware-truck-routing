from datetime import UTC, datetime
from unittest.mock import patch

from django.core.cache import caches
from django.test import SimpleTestCase

from trips.services import weather
from trips.services.http import ExternalServiceError


def utc(day, hour, minute=0):
    return datetime(2026, 12, day, hour, minute, tzinfo=UTC)


def hourly(hours=24, **changes):
    values = {field: [0.0] * hours for field in weather.HOURLY_FIELDS}
    return {"hourly": {**values, **changes}}


class ForecastAtTests(SimpleTestCase):
    forecast = weather.Forecast(
        start=utc(7, 0), wind=[10, 20, 40], rain=[0.1, 0.2, 0.3], snow=[1, 2, 3]
    )

    def test_wind_is_interpolated(self):
        self.assertEqual(self.forecast.at(utc(7, 0)).wind_mph, 10)
        self.assertEqual(self.forecast.at(utc(7, 0, 30)).wind_mph, 15)
        self.assertEqual(self.forecast.at(utc(7, 1, 15)).wind_mph, 25)

    def test_rain_and_snow_use_the_total_of_the_hour_that_contains_the_moment(self):
        """The value stamped 01:00 is what falls from 00:00 to 01:00."""
        for minute in (0, 20, 59):
            conditions = self.forecast.at(utc(7, 0, minute))
            self.assertEqual((conditions.rain_in, conditions.snow_in), (0.2, 2))
        self.assertEqual(self.forecast.at(utc(7, 1)).rain_in, 0.3)

    def test_a_moment_outside_the_forecast_is_an_error(self):
        for moment in (utc(6, 23, 59), utc(7, 2)):
            with self.assertRaises(ExternalServiceError):
                self.forecast.at(moment)


class FetchForecastsTests(SimpleTestCase):
    def setUp(self):
        caches["forecasts"].clear()

    def fetch(self, points, answer, start=utc(7, 22), end=utc(8, 23, 30)):
        with patch.object(weather, "get_json", side_effect=answer) as self.get_json:
            return weather.fetch_forecasts(points, start, end)

    def test_rain_includes_showers(self):
        data = hourly(rain=[0.1] * 24, showers=[0.15] * 24)
        (forecast,) = self.fetch([(-100, 40)], [data])
        self.assertEqual(forecast.rain[0], 0.25)

    def test_asks_for_every_day_of_the_trip(self):
        """A trip that ends at 23:30 also needs the value stamped 00:00 the next day."""
        self.fetch([(-100, 40)], [hourly()])
        params = self.get_json.call_args.args[1]
        self.assertEqual((params["start_date"], params["end_date"]), ("2026-12-07", "2026-12-09"))

    def test_keeps_the_order_and_asks_once_for_repeated_points(self):
        answer = [[hourly(wind_speed_10m=[speed] * 24) for speed in (10, 20)]]
        forecasts = self.fetch([(-100, 40), (-90, 40), (-100, 40.001)], answer)
        self.assertEqual([forecast.wind[0] for forecast in forecasts], [10, 20, 10])
        self.assertEqual(self.get_json.call_args.args[1]["longitude"], "-100.0,-90.0")

    def test_many_points_are_split_into_batches(self):
        def answer(url, params, name):
            return [
                hourly(wind_speed_10m=[float(lon)] * 24) for lon in params["longitude"].split(",")
            ]

        points = [(-float(i) / 10, 40.0) for i in range(250)]
        forecasts = self.fetch(points, answer)
        self.assertEqual([forecast.wind[0] for forecast in forecasts], [lon for lon, _ in points])
        self.assertEqual(self.get_json.call_count, 3)

    def test_huge_trips_share_forecasts_to_respect_the_free_plan(self):
        points = [(-70 - i * 0.1, 40.0) for i in range(900)]
        places = weather._snap_to_grid(points)
        self.assertLessEqual(len(set(places)), weather.MAX_PLACES)
        self.assertEqual(len(places), len(points))

    def test_second_search_uses_the_cache(self):
        self.fetch([(-100, 40)], [hourly()])
        self.fetch([(-100, 40)], [], start=utc(7, 5))  # Another hour of the same day.
        self.assertEqual(self.get_json.call_count, 0)

    def test_missing_values_are_not_calm_weather(self):
        with self.assertRaises(ExternalServiceError):
            self.fetch([(-100, 40)], [hourly(wind_speed_10m=[None] * 24)])
