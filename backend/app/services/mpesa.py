import base64
from datetime import datetime
from zoneinfo import ZoneInfo

import requests
from flask import current_app


def get_mpesa_base_url():
    environment = current_app.config.get("MPESA_ENVIRONMENT", "sandbox")

    if environment == "sandbox":
        return "https://sandbox.safaricom.co.ke"

    if environment == "production":
        return "https://api.safaricom.co.ke"

    raise ValueError("Invalid M-Pesa environment configuration.")


def get_access_token():
    consumer_key = current_app.config.get("MPESA_CONSUMER_KEY")
    consumer_secret = current_app.config.get("MPESA_CONSUMER_SECRET")

    if not consumer_key or not consumer_secret:
        raise ValueError("M-Pesa API credentials are not configured.")

    url = (
        f"{get_mpesa_base_url()}"
        "/oauth/v1/generate?grant_type=client_credentials"
    )

    response = requests.get(
        url,
        auth=(consumer_key, consumer_secret),
        timeout=30,
    )

    response.raise_for_status()

    token = response.json().get("access_token")

    if not token:
        raise ValueError("Safaricom did not return an access token.")

    return token


def generate_password(shortcode, passkey, timestamp):
    password_string = f"{shortcode}{passkey}{timestamp}"

    return base64.b64encode(
        password_string.encode("utf-8")
    ).decode("utf-8")


def initiate_stk_push(phone_number, amount, account_reference):
    shortcode = current_app.config.get("MPESA_SHORTCODE")
    passkey = current_app.config.get("MPESA_PASSKEY")
    callback_url = current_app.config.get("MPESA_CALLBACK_URL")

    if not all([shortcode, passkey, callback_url]):
        raise ValueError("M-Pesa STK Push configuration is incomplete.")

    phone = str(phone_number).strip()

    if phone.startswith("+"):
        phone = phone[1:]

    if phone.startswith("0"):
        phone = "254" + phone[1:]

    if phone.startswith("7") or phone.startswith("1"):
        phone = "254" + phone

    if len(phone) != 12 or not phone.isdigit() or not phone.startswith("254"):
        raise ValueError("Enter a valid Kenyan M-Pesa phone number.")

    payment_amount = int(amount)

    if payment_amount < 1:
        raise ValueError("M-Pesa payment amount must be at least KSh 1.")

    timestamp = datetime.now(
        ZoneInfo("Africa/Nairobi")
    ).strftime("%Y%m%d%H%M%S")

    password = generate_password(
        shortcode,
        passkey,
        timestamp,
    )

    access_token = get_access_token()

    payload = {
        "BusinessShortCode": int(shortcode),
        "Password": password,
        "Timestamp": timestamp,
        "TransactionType": "CustomerPayBillOnline",
        "Amount": payment_amount,
        "PartyA": int(phone),
        "PartyB": int(shortcode),
        "PhoneNumber": int(phone),
        "CallBackURL": callback_url,
        "AccountReference": str(account_reference)[:12],
        "TransactionDesc": "Rent payment",
    }

    response = requests.post(
        f"{get_mpesa_base_url()}/mpesa/stkpush/v1/processrequest",
        json=payload,
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        },
        timeout=30,
    )

    response.raise_for_status()

    return response.json()
