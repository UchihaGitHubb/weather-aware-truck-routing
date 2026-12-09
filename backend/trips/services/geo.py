"""Small geometry helpers. Points are always (lon, lat), the GeoJSON order."""

import math


def offset_point(a, b, position, sideways):
    """A point beside the straight line a-b.

    `position` is how far along the line it is (0 to 1). `sideways` is how far it
    moves away from the line, as a fraction of the line's length; the sign picks the side.
    """
    lon_scale = math.cos(math.radians((a[1] + b[1]) / 2))
    dx, dy = (b[0] - a[0]) * lon_scale, b[1] - a[1]
    x = a[0] * lon_scale + dx * position - dy * sideways
    y = a[1] + dy * position + dx * sideways
    return (x / lon_scale, y)


def simplify(points, tolerance=0.001):
    """Douglas-Peucker: drops points that barely change the shape (0.001 deg is ~100 m)."""
    if len(points) < 3:
        return list(points)
    keep = {0, len(points) - 1}
    pending = [(0, len(points) - 1)]
    while pending:
        start, end = pending.pop()
        (ax, ay), (bx, by) = points[start], points[end]
        dx, dy = bx - ax, by - ay
        length_squared = dx * dx + dy * dy
        farthest, farthest_distance = None, tolerance**2
        for i in range(start + 1, end):
            px, py = points[i]
            t = 0
            if length_squared:
                t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / length_squared))
            gap = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2
            if gap > farthest_distance:
                farthest, farthest_distance = i, gap
        if farthest is not None:
            keep.add(farthest)
            pending += [(start, farthest), (farthest, end)]
    return [points[i] for i in sorted(keep)]
