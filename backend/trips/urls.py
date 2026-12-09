from django.urls import path

from .views import PlaceSearchView, RoutesView

urlpatterns = [
    path("places/", PlaceSearchView.as_view()),
    path("routes/", RoutesView.as_view()),
]
