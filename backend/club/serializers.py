from rest_framework import serializers

from .models import ClubApplication


class ClubApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClubApplication
        fields = ["full_name", "email", "company", "linkedin_url", "note"]
        extra_kwargs = {
            # A second submit from the same address updates the row; the
            # default UniqueValidator would reject that as a duplicate.
            "email": {"validators": []},
        }

    def validate_full_name(self, value):
        name = value.strip()
        if len(name) < 2:
            raise serializers.ValidationError("Enter your full name.")
        return name

    def validate_email(self, value):
        return value.strip().lower()

    def validate_company(self, value):
        company = value.strip()
        if not company:
            raise serializers.ValidationError("Enter your company or startup.")
        return company

    def validate_linkedin_url(self, value):
        url = (value or "").strip()
        if url and not url.startswith(("http://", "https://")):
            url = f"https://{url}"
        return url

    def validate_note(self, value):
        note = value.strip()
        if len(note) < 20:
            raise serializers.ValidationError(
                "Tell us a little more about what you would bring, and what you hope to get."
            )
        if len(note) > 2000:
            raise serializers.ValidationError("Keep this under 2,000 characters.")
        return note
