"""Summarises each route and ranks them. Pure functions: no network, no Django."""

from dataclasses import dataclass

from .risk import RiskLevel


@dataclass(frozen=True)
class RouteSummary:
    """Rounded on purpose: routes are compared using the same figures the user sees."""

    miles_by_level: dict
    average_risk: float  # 1 (Low) to 5 (No Travel), weighted by miles.
    worst_level: RiskLevel
    minutes: int


def summarize(stretches, total_seconds):
    """`stretches` is a list of (miles, risk level) that covers the whole route."""
    miles = dict.fromkeys(RiskLevel, 0.0)
    for length, level in stretches:
        miles[level] += length
    total = sum(miles.values())
    return RouteSummary(
        miles_by_level={level: round(value, 1) for level, value in miles.items()},
        average_risk=round(sum(level * value for level, value in miles.items()) / total, 3),
        worst_level=max(level for _, level in stretches),
        minutes=round(total_seconds / 60),
    )


def _is_blocked(summary):
    return summary.worst_level == RiskLevel.NO_TRAVEL


# In order of importance; a lower value is better. The assessment starts at Severe miles:
# the first two lines are our rule for No Travel, which puts those routes last. The text
# explains why a route beats another one, where {} are the values of each.
CRITERIA = (
    ("avoids No Travel weather", _is_blocked),
    ("has fewer No Travel miles ({} vs {})", lambda s: s.miles_by_level[RiskLevel.NO_TRAVEL]),
    ("has fewer Severe miles ({} vs {})", lambda s: s.miles_by_level[RiskLevel.SEVERE]),
    ("has fewer High miles ({} vs {})", lambda s: s.miles_by_level[RiskLevel.HIGH]),
    ("has a lower average risk ({} vs {})", lambda s: s.average_risk),
    ("is faster with the same weather risk", lambda s: s.minutes),
)


def rank(summaries):
    """Positions of the summaries, best first."""

    def preference(position):
        return [value(summaries[position]) for _, value in CRITERIA]

    return sorted(range(len(summaries)), key=preference)


def recommend(summaries):
    """Returns (position of the best route or None, reason)."""
    first, *others = rank(summaries)
    best = summaries[first]
    if _is_blocked(best):
        return None, "Every route crosses No Travel weather. Try another departure time."
    if not others:
        return first, "It is the only route found."
    second = summaries[others[0]]
    for text, value in CRITERIA:
        if value(best) != value(second):
            why = text.format(value(best), value(second))
            return first, f"Compared with the next best route, it {why}."
    return first, "It is as good as the next best route."
