from django.contrib import admin

from .models import ClubApplication


@admin.register(ClubApplication)
class ClubApplicationAdmin(admin.ModelAdmin):
    list_display = ["full_name", "email", "company", "created_at", "updated_at"]
    search_fields = ["full_name", "email", "company"]
    readonly_fields = ["created_at", "updated_at"]
