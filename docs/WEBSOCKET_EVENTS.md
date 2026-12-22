# Socket.IO

POST stream-ticket exchanges the current school session for a random, single-use 15-second ticket. Supply it in handshake auth.ticket on /transport-stream using websocket transport. Room membership is determined server-side. The trip.changed event carries no coordinates. Clients reload GET live under current authorization. A 15-second refresh also discovers trips and renews disconnected subscriptions. Sockets close after five minutes.

Use HTTPS and WSS on deployed hosts. Forward the upgrade headers and /transport-stream/ to the API. Keep the same backend instance for ticket and handshake. A distributed ticket store and clustered adapter are pending.
