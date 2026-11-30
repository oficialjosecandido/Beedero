from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("messaging", "0009_messagereport_resolution"),
    ]

    operations = [
        migrations.AddIndex(
            model_name="message",
            index=models.Index(fields=["conversation", "id"], name="msg_conv_id"),
        ),
        migrations.AddIndex(
            model_name="message",
            index=models.Index(
                condition=models.Q(read_at__isnull=True),
                fields=["conversation"],
                name="msg_unread_conv",
            ),
        ),
        migrations.AddIndex(
            model_name="orgmessage",
            index=models.Index(fields=["org_conversation", "id"], name="orgmsg_conv_id"),
        ),
        migrations.AddIndex(
            model_name="orgmessage",
            index=models.Index(
                condition=models.Q(read_at__isnull=True),
                fields=["org_conversation"],
                name="orgmsg_unread_conv",
            ),
        ),
    ]
