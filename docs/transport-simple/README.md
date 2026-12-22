# Green Valley transport walkthrough

Local demo only. Sign in at http://green-valley-school.localhost:4300/ as a school administrator. Expand Transport Management under Operations.

![Navigation](01-sidebar.png)

## 1. Register a bus

Choose Bus Management and Add bus. Enter a unique fleet number, registration number, vehicle type and capacity. The example uses GV-40 with 40 seats. Leave driver and route empty if they do not exist yet.

![Bus management](02-buses.png)

## 2. Assign a driver

Open Driver Management and Add driver. Select a staff member or create an employee by entering a new name and mobile number. Enter the licence number and expiry date. Choose GV-40 and save. The driver will appear in the route editor.

![Driver management](03-drivers.png)

## 3. Plan the route

In Route Management choose Create route. Name the route and select the bus. If the school has no location, select it on the map and confirm it once. This demo uses a test location in Lucknow. Do not use these example locations for real journeys.

Search for a stop or click the map. Drag a pin to correct it. Use the grip or arrows to reorder stops. Expand Times for optional pickup and drop-off times. The school stays at both ends. Save route links the bus.

![Route designer](04-map.png)

The local map uses OpenStreetMap tiles and searches saved stops. Straight lines indicate sequence only. Real place search needs a Google Maps browser key with Maps JavaScript and Places enabled. Road previews and road saving need the transport-road entitlement and GOOGLE_ROUTES_SERVER_KEY on the API server. Keep the server key out of Angular. Existing route records can contain historical demo distances.

![Route list](05-routes.png)

## 4. Assign students

Select Student Allocation, choose the bus, then filter the academic year, class and section. Check the students and select their pickup points. You can apply one stop to the group and then change individual pickups. Check remaining seats before choosing Save allocation.

![Select pupils](06-allocation.png)

Use Assigned students to change pickup, transfer a pupil or remove a ride. The example bus has four riders and 36 free seats. Other buses can also have seats reserved for staff.

![Saved list](07-assigned.png)

## 5. Check a pupil

Open Students and search for TR-SIMPLE-0. Select the row to view transport details. Assign transport returns to the allocation screen with the pupil selected.

![Profile](12-profile.png)

[Light theme](09-light.png) · [Hindi](10-hindi.png) · [Phone layout](11-mobile.png)
