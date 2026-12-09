from rest_framework.response import Response
from rest_framework.views import APIView

from .presenters import plan_to_json
from .serializers import RouteRequestSerializer
from .services.http import ExternalServiceError
from .services.places import search_places
from .services.planner import plan_trip
from .services.routing import NoRouteError


class BaseView(APIView):
    """Turns service errors into clear JSON responses."""

    def handle_exception(self, exc):
        if isinstance(exc, ExternalServiceError):
            return Response({"detail": str(exc)}, status=502)
        if isinstance(exc, NoRouteError):
            return Response({"detail": str(exc)}, status=422)
        return super().handle_exception(exc)


class PlaceSearchView(BaseView):
    def get(self, request):
        query = request.query_params.get("q", "").strip()
        if len(query) < 2:
            return Response([])
        return Response(search_places(query))


class RoutesView(BaseView):
    def post(self, request):
        serializer = RouteRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        trip = serializer.validated_data
        plan = plan_trip(
            origin=(trip["origin"]["lon"], trip["origin"]["lat"]),
            destination=(trip["destination"]["lon"], trip["destination"]["lat"]),
            departure=trip["departure"],
            cargo_lb=trip["cargo_lb"],
            interval_miles=trip["interval_miles"],
        )
        return Response(plan_to_json(plan))
