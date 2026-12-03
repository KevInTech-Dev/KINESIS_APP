from django.urls import path

from .views import (
    FedaPayWebhookView,
    PaiementAttemptView,
    PaiementDetailView,
    PaiementListView,
    PaiementSimulationView,
)

urlpatterns = [
    path("", PaiementListView.as_view(), name="payment-list"),
    path(
        "reservations/<uuid:reservation_id>/initier/",
        PaiementAttemptView.as_view(),
        name="payment-attempt",
    ),
    path("<uuid:pk>/simulation/", PaiementSimulationView.as_view(), name="payment-simulation"),
    path("<uuid:pk>/", PaiementDetailView.as_view(), name="payment-detail"),
    path("fedapay/webhook/", FedaPayWebhookView.as_view(), name="fedapay-webhook"),
]
