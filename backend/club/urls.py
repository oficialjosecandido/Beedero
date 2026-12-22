from django.urls import path

from . import views

urlpatterns = [
    path("club/olisipo/apply/", views.OlisipoApplyView.as_view()),
]
