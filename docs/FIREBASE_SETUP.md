# Push delivery status

The demo writes transport notifications to the school inbox only. No FCM messages are sent. Firebase token registration, device revocation, APNs configuration and production push delivery are pending. Use a separate test Firebase project, restrict service account access and test only on opted-in devices. Do not include student names, coordinates or credentials in push payloads.
