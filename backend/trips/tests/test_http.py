from unittest.mock import Mock, patch

from django.test import SimpleTestCase

from trips.services.http import ExternalServiceError, get_json


class GetJsonTests(SimpleTestCase):
    def test_a_rate_limit_asks_the_user_to_wait(self):
        with patch("trips.services.http.requests.get", return_value=Mock(status_code=429)):
            with self.assertRaisesMessage(ExternalServiceError, "try again in a minute"):
                get_json("https://example.com", {}, "weather")
