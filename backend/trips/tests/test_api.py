from datetime import UTC, datetime, timedelta
from datetime import timezone as dt_timezone
from unittest.mock import patch

from django.test import SimpleTestCase
from django.utils import timezone

from trips.services.http import ExternalServiceError
from trips.services.places import search_places
from trips.services.routing import Route
from trips.services.weather import Forecast

CHICAGO = {"name": "Chicago, Illinois", "lat": 41.85, "lon": -87.65}
DENVER = {"name": "Denver, Colorado", "lat": 39.74, "lon": -104.98}


def trip(**changes):
    departure = (timezone.now() + timedelta(hours=1)).isoformat()
    return {
        "origin": CHICAGO,
        "destination": DENVER,
        "departure": departure,
        "cargo_lb": 20000,
        **changes,
    }


class RoutesApiTests(SimpleTestCase):
    def post(self, body):
        return self.client.post("/api/routes/", body, content_type="application/json")

    def assertRejected(self, field, **changes):
        response = self.post(trip(**changes))
        self.assertEqual(response.status_code, 400)
        self.assertIn(field, response.json())

    def test_rejects_invalid_trips(self):
        now = timezone.now()
        self.assertRejected("destination", destination=None)
        self.assertRejected("non_field_errors", destination=CHICAGO)
        self.assertRejected("cargo_lb", cargo_lb=-1)
        self.assertRejected("cargo_lb", cargo_lb=80001)
        self.assertRejected("interval_miles", interval_miles=30)
        self.assertRejected("departure", departure=(now - timedelta(hours=2)).isoformat())
        self.assertRejected("departure", departure=(now + timedelta(days=11)).isoformat())

    def test_rejects_a_departure_without_utc_offset(self):
        self.assertRejected("departure", departure="2026-12-07T08:00")

    def test_converts_the_departure_to_utc(self):
        local = (timezone.now() + timedelta(hours=1)).astimezone(dt_timezone(timedelta(hours=-6)))
        with patch("trips.views.plan_trip", side_effect=ExternalServiceError("stop")) as plan:
            self.post(trip(departure=local.isoformat()))
        departure = plan.call_args.kwargs["departure"]
        self.assertEqual((departure, departure.utcoffset()), (local, timedelta(0)))

    def test_reports_external_failure(self):
        with patch("trips.views.plan_trip", side_effect=ExternalServiceError("down")):
            response = self.post(trip())
        self.assertEqual((response.status_code, response.json()), (502, {"detail": "down"}))

    def test_response(self):
        route = Route([(-100.0, 40.0), (-99.0, 40.0)], [0.0, 60.0], [0.0, 3600.0])
        zeros = [0.0] * 400
        midnight = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
        forecast = Forecast(midnight, [36.0] * 400, zeros, zeros)
        with (
            patch("trips.services.planner.find_routes", return_value=[route]),
            patch("trips.services.planner.fetch_forecasts", return_value=[forecast] * 4),
        ):
            response = self.post(trip(cargo_lb=41000))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["recommended_id"], 1)
        (planned,) = body["routes"]
        self.assertEqual((planned["miles"], planned["minutes"]), (60, 60))
        self.assertEqual(planned["miles_by_level"]["severe"], 60)
        self.assertEqual([c["mile"] for c in planned["checkpoints"]], [0, 25, 50, 60])
        self.assertEqual(planned["checkpoints"][0]["wind"], {"mph": 36.0, "level": "severe"})
        self.assertEqual(
            planned["stretches"], [{"level": "severe", "line": [[-100, 40], [-99, 40]]}]
        )

    def test_stretches_change_level_half_way_between_checkpoints(self):
        route = Route([(-100.0, 40.0), (-99.0, 40.0)], [0.0, 50.0], [0.0, 36000.0])
        midnight = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
        zeros = [0.0] * 400
        calm, storm = (Forecast(midnight, [mph] * 400, zeros, zeros) for mph in (5.0, 60.0))
        with (
            patch("trips.services.planner.find_routes", return_value=[route]),
            patch("trips.services.planner.fetch_forecasts", return_value=[calm, storm, storm]),
        ):
            (planned,) = self.post(trip()).json()["routes"]
        self.assertEqual(
            planned["stretches"],
            [
                {"level": "low", "line": [[-100, 40], [-99.75, 40]]},
                {"level": "no_travel", "line": [[-99.75, 40], [-99, 40]]},
            ],
        )
        self.assertEqual(planned["miles_by_level"]["no_travel"], 37.5)


class PlaceSearchTests(SimpleTestCase):
    def test_filters_by_state(self):
        results = [
            {"name": "Springfield", "admin1": state, "latitude": 1, "longitude": 2}
            for state in ("Missouri", "Illinois")
        ]
        with patch("trips.services.places.get_json", return_value={"results": results}):
            places = search_places("Springfield, Illi")
        self.assertEqual([place["name"] for place in places], ["Springfield, Illinois"])
