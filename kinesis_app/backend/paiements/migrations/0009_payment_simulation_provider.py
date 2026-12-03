from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("paiements", "0008_cinetpay_notify_token"),
    ]

    operations = [
        migrations.AlterField(
            model_name="paiement",
            name="fournisseur",
            field=models.CharField(
                choices=[
                    ("FEDAPAY", "FedaPay"),
                    ("CINETPAY", "CinetPay"),
                    ("SIMULATION", "Simulation locale"),
                ],
                default="FEDAPAY",
                max_length=20,
            ),
        ),
    ]
