# Driver and helper

Use the [Ionic login](http://green-valley-school.localhost:8100/login). A DRIVER membership and the unique staff account link must match the assigned driver. HELPER must match the assigned conductor. The test fixture provisions these links only for demo users. A general crew credential provisioning screen is pending.

1. Verify bus plate, stops and direction. Grant precise location on the driver device.
2. Start the assigned trip. The watcher runs while the trip is active. On returning to an active trip choose Resume GPS.
3. The helper opens Passengers and confirms each boarding, absence and drop. Reconcile all passengers before the driver selects Complete trip.
4. SOS requires a second tap and writes to the school inbox. It does not call emergency services. Use the school's normal emergency process.

![Driver](transport-walkthrough/21-driver.png)
![Helper](transport-walkthrough/24-helper.png)
