"""City search (Open-Meteo geocoding), limited to the United States."""

from .http import get_json

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"


def search_places(query, limit=6):
    """Accepts "Denver" or "Denver, Colorado"."""
    city, _, state = (part.strip() for part in query.partition(","))
    data = get_json(
        GEOCODING_URL,
        {"name": city, "count": 50 if state else limit, "countryCode": "US", "language": "en"},
        "place search",
    )
    places = [
        {
            "name": ", ".join(filter(None, [item["name"], item.get("admin1")])),
            "lat": item["latitude"],
            "lon": item["longitude"],
        }
        for item in data.get("results", [])
        if item.get("admin1", "").lower().startswith(state.lower())
    ]
    return places[:limit]
