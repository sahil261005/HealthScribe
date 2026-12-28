from django.http import JsonResponse
from django.urls import path

from . import views


def health(request):
    return JsonResponse({"status": "ok", "service": "django_api"})


urlpatterns = [
    path('health/', health),
    path('health', health),

    path('auth/register/', views.RegisterView.as_view()),
    path('auth/sample/', views.SamplePatientView.as_view()),
    path('auth/login/', views.LoginView.as_view()),
    path('auth/refresh/', views.RefreshView.as_view()),
    path('auth/profile/', views.ProfileView.as_view()),

    path('save_record/', views.SaveRecordView.as_view()),
    path('chat_data/', views.ChatDataView.as_view()),
    path('records/<int:record_id>/transcript/', views.TranscriptView.as_view()),

    path('safety/', views.SafetyView.as_view()),
    path('medicines/lookup/', views.MedicineLookupView.as_view()),
    path('allergies/check/', views.AllergyCheckView.as_view()),
    path('medicines/<int:medicine_id>/', views.StillTakingView.as_view()),
    path('interactions/<int:interaction_id>/explain/', views.ExplainInteractionView.as_view()),

    path('share/generate/', views.GenerateShareLinkView.as_view()),
    path('share/<uuid:token>/', views.SharedReportView.as_view()),
]
