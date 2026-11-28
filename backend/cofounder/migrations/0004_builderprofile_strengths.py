from django.db import migrations, models


def forwards(apps, schema_editor):
    BuilderProfile = apps.get_model("cofounder", "BuilderProfile")
    for profile in BuilderProfile.objects.all().iterator():
        value = (getattr(profile, "primary_strength", None) or "").strip()
        profile.strengths = [value] if value else []
        profile.save(update_fields=["strengths"])


def backwards(apps, schema_editor):
    BuilderProfile = apps.get_model("cofounder", "BuilderProfile")
    for profile in BuilderProfile.objects.all().iterator():
        strengths = profile.strengths if isinstance(profile.strengths, list) else []
        profile.primary_strength = strengths[0] if strengths else ""
        profile.save(update_fields=["primary_strength"])


class Migration(migrations.Migration):
    dependencies = [
        ("cofounder", "0003_staff_rls_bypass"),
    ]

    operations = [
        migrations.AddField(
            model_name="builderprofile",
            name="strengths",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.RunPython(forwards, backwards),
        migrations.RemoveIndex(
            model_name="builderprofile",
            name="cofounder_b_is_acti_9b7c25_idx",
        ),
        migrations.RemoveField(
            model_name="builderprofile",
            name="primary_strength",
        ),
        migrations.AddIndex(
            model_name="builderprofile",
            index=models.Index(fields=["is_active"], name="cofounder_b_is_acti_9b7c25_idx"),
        ),
    ]
