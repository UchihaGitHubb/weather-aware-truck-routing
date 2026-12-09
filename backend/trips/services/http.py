"""One place to call external APIs, so every failure looks the same to the views."""

import requests

TIMEOUT_SECONDS = 20


class ExternalServiceError(Exception):
    """An external API failed or returned something we cannot use."""


def get_json(url, params, service_name, accept_status=()):
    """`accept_status` lists error codes whose JSON body the caller wants to read."""
    try:
        response = requests.get(
            url,
            params=params,
            timeout=TIMEOUT_SECONDS,
            headers={"User-Agent": "weather-aware-truck-routing/1.0"},
        )
        if response.status_code == 429:
            raise ExternalServiceError(
                f"The {service_name} service is receiving too many requests. "
                "Please try again in a minute."
            )
        if response.status_code not in accept_status:
            response.raise_for_status()
        return response.json()
    except (requests.RequestException, ValueError) as error:
        raise ExternalServiceError(f"The {service_name} service is not available.") from error
