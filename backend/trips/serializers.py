from datetime import UTC, timedelta

from django.utils import timezone
from rest_framework import serializers

INTERVAL_CHOICES = (10, 25, 50)
MAX_CARGO_LB = 80_000  # Legal gross weight limit for a truck on US interstates.
# The forecast reaches 15 days ahead; this leaves room for the longest trips.
MAX_DAYS_AHEAD = 10


class PlaceSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)


class MomentField(serializers.DateTimeField):
    """A date and time with its UTC offset. Without one we would have to guess the hour."""

    default_error_messages = {"no_offset": "Include the UTC offset, for example -06:00."}

    def enforce_timezone(self, value):
        if timezone.is_naive(value):
            self.fail("no_offset")
        return value.astimezone(UTC)


class RouteRequestSerializer(serializers.Serializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    departure = MomentField()
    cargo_lb = serializers.FloatField(min_value=0, max_value=MAX_CARGO_LB)
    interval_miles = serializers.ChoiceField(choices=INTERVAL_CHOICES, default=25)

    def validate_departure(self, departure):
        now = timezone.now()
        # One hour of tolerance: "leaving now" is already in the past when it arrives.
        if departure < now - timedelta(hours=1):
            raise serializers.ValidationError("The departure time is in the past.")
        if departure > now + timedelta(days=MAX_DAYS_AHEAD):
            raise serializers.ValidationError(
                f"Choose a departure within the next {MAX_DAYS_AHEAD} days; "
                "there is no reliable forecast after that."
            )
        return departure

    def validate(self, data):
        origin, destination = data["origin"], data["destination"]
        if (origin["lat"], origin["lon"]) == (destination["lat"], destination["lon"]):
            raise serializers.ValidationError("Origin and destination must be different.")
        return data
