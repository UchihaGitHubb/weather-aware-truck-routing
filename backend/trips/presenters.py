"""Turns a plan into the JSON the browser receives."""

from itertools import groupby

from .services.geo import simplify


def plan_to_json(plan):
    return {
        "recommended_id": plan.recommended_id,
        "reason": plan.reason,
        "routes": [_route(planned) for planned in plan.routes],
        "heatmap": [
            {"lon": round(item.point[0], 4), "lat": round(item.point[1], 4), **item.intensity}
            for item in plan.heatmap
        ],
    }


def _route(planned):
    summary = planned.summary
    return {
        "id": planned.id,
        "miles": round(planned.route.total_miles, 1),
        "minutes": summary.minutes,
        "arrival": _time(planned.checkpoints[-1].eta),
        "average_risk": summary.average_risk,
        "worst_level": _name(summary.worst_level),
        "miles_by_level": {_name(k): miles for k, miles in summary.miles_by_level.items()},
        "stretches": _stretches(planned),
        "checkpoints": [_checkpoint(checkpoint) for checkpoint in planned.checkpoints],
    }


def _stretches(planned):
    """The road split by risk level. Neighbouring checkpoints with the same level are joined."""
    stretches, mile = [], 0.0
    for level, group in groupby(planned.checkpoints, key=lambda c: c.risk.level):
        end = mile + sum(checkpoint.miles_covered for checkpoint in group)
        line = simplify(planned.route.between(mile, end))
        stretches.append(
            {"level": _name(level), "line": [(round(lon, 5), round(lat, 5)) for lon, lat in line]}
        )
        mile = end
    return stretches


def _checkpoint(checkpoint):
    lon, lat = checkpoint.point
    conditions, risk = checkpoint.conditions, checkpoint.risk
    return {
        "mile": round(checkpoint.mile, 1),
        "lon": round(lon, 5),
        "lat": round(lat, 5),
        "eta": _time(checkpoint.eta),
        "level": _name(risk.level),
        "wind": {"mph": conditions.wind_mph, "level": _name(risk.wind)},
        "rain": {"in_per_hour": conditions.rain_in, "level": _name(risk.rain)},
        "snow": {"in_per_hour": conditions.snow_in, "level": _name(risk.snow)},
    }


def _name(level):
    return level.name.lower()


def _time(moment):
    return moment.strftime("%Y-%m-%dT%H:%M:%SZ")
